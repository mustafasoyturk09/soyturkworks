import {XMLParser,XMLValidator} from 'fast-xml-parser';

const AUTH='https://efaturaws.izibiz.com.tr/AuthenticationWS';
const INVOICE='https://efaturaws.izibiz.com.tr/EInvoiceWS';
const uuidPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const parser=new XMLParser({removeNSPrefix:true,ignoreAttributes:false,parseTagValue:false});
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const header=session=>`<REQUEST_HEADER><SESSION_ID>${escape(session)}</SESSION_ID><APPLICATION_NAME>SoyturkWorks</APPLICATION_NAME><COMPRESSED>N</COMPRESSED></REQUEST_HEADER>`;

// Only expose numeric provider codes. Fault text can contain invoice or account data.
async function request(fetcher,url,operation,fields){
  const body=`<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ei="http://schemas.i2i.com/ei/wsdl"><soap:Body><ei:${operation}Request>${fields}</ei:${operation}Request></soap:Body></soap:Envelope>`;
  const response=await fetcher(url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(45000),headers:{'Content-Type':'text/xml; charset=utf-8',SOAPAction:'""'},body});
  const xml=await response.text();
  if(xml.length>1_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('İzibiz yanıtı okunamadı.');
  const soap=parser.parse(xml)?.Envelope?.Body,key=operation+'Response',result=soap?.[key];
  const fault=soap?.Fault,detail=fault?.detail;
  if(!response.ok||fault||!Object.hasOwn(soap||{},key)||result?.ERROR_TYPE){
    const code=result?.ERROR_TYPE?.ERROR_CODE||detail?.RequestFault?.ERROR_CODE||detail?.REQUEST_ERROR?.ERROR_CODE||detail?.ERROR_TYPE?.ERROR_CODE;
    const suffix=/^-?\d{1,10}$/.test(code||'')?' (kod '+code+')':'';
    throw Object.assign(Error('İzibiz işlemi doğrulanamadı.'),{providerCode:suffix});
  }
  return result;
}

async function login({username,password,fetcher}){
  const result=await request(fetcher,AUTH,'Login',header('0')+`<USER_NAME>${escape(username)}</USER_NAME><PASSWORD>${escape(password)}</PASSWORD>`);
  if(typeof result?.SESSION_ID!=='string'||!result.SESSION_ID.trim()||result.SESSION_ID==='0')throw Error('İzibiz oturumu doğrulanamadı.');
  return result.SESSION_ID;
}

async function verifyStatus(fetcher,session,uuid){
  if(!uuidPattern.test(uuid||''))return {verified:false};
  const result=await request(fetcher,INVOICE,'GetInvoiceStatus',header(session)+`<INVOICE UUID="${escape(uuid)}"/>`);
  const item=result?.INVOICE_STATUS,code=String(item?.STATUS_CODE??'');
  const matches=String(item?.['@_UUID']||'').toLowerCase()===uuid.toLowerCase();
  return {verified:matches&&['100','101','102','140','141'].includes(code)&&(!item.DIRECTION||item.DIRECTION==='OUT'),statusCode:code};
}

// Reconcile only the UUID already reserved for this source. Never upload here.
export async function lookupDraft({username,password,uuid,fetcher=fetch}){
  return verifyStatus(fetcher,await login({username,password,fetcher}),uuid);
}

async function checkExisting(fetcher,session,recipient,issueDate,payableCents){
  const search=`<INVOICE_SEARCH_KEY><LIMIT>200</LIMIT><START_DATE>${issueDate}</START_DATE><END_DATE>${issueDate}</END_DATE><READ_INCLUDED>true</READ_INCLUDED><DIRECTION>OUT</DIRECTION><RECEIVER>${recipient}</RECEIVER><DRAFT_FLAG>Y</DRAFT_FLAG></INVOICE_SEARCH_KEY><HEADER_ONLY>Y</HEADER_ONLY>`;
  const listing=await request(fetcher,INVOICE,'GetInvoice',header(session)+search);
  const found=listing?.INVOICE,items=found===undefined?[]:Array.isArray(found)?found:[found];
  if(items.length>=200)throw Error('Sonuç sınırı aşıldı.');
  for(const item of items){
    const h=item?.HEADER,amount=h?.PAYABLE_AMOUNT;
    if(h?.RECEIVER!==recipient||String(h.ISSUE_DATE||'').slice(0,10)!==issueDate||amount?.['@_currencyID']!=='TRY')throw Error('Kayıt başlığı doğrulanamadı.');
    const parts=/^(\d+)(?:\.(\d{1,2})0*)?$/.exec(amount['#text']||'');
    const cents=parts?Number(parts[1])*100+Number((parts[2]||'').padEnd(2,'0')):NaN;
    if(!Number.isSafeInteger(cents))throw Error('Tutar doğrulanamadı.');
    if(cents===payableCents)throw Object.assign(Error('İzibiz’de aynı alıcı, tarih ve tutarda kayıt var.'),{duplicate:true});
  }
}

export async function loadDraftOnly({username,password,xml,uuid,recipient,issueDate,payableCents,fetcher=fetch}){
  if(!username||!password||typeof xml!=='string'||!xml||Buffer.byteLength(xml)>5_000_000||!/^\d{10,11}$/.test(recipient||'')||!/^\d{4}-\d{2}-\d{2}$/.test(issueDate||'')||!Number.isSafeInteger(payableCents)||payableCents<=0)throw Error('Taslak isteği geçersiz.');
  let session,stage='İzibiz oturumu açılamadı';
  try{
    session=await login({username,password,fetcher});
    stage='İzibiz’deki mevcut faturalar kontrol edilemedi';
    await checkExisting(fetcher,session,recipient,issueDate,payableCents);
  }catch(error){
    if(error.duplicate)throw error;
    throw Object.assign(Error(stage+(error.providerCode||'')+'. Taslak yüklemesi başlamadı.'),{beforeUpload:true});
  }
  // Once the write may have reached the provider, its lock must survive any error.
  const content=Buffer.from(xml,'utf8').toString('base64');
  const result=await request(fetcher,INVOICE,'LoadInvoice',header(session)+`<INVOICE><CONTENT>${content}</CONTENT></INVOICE>`);
  if(result?.REQUEST_RETURN?.RETURN_CODE!=='0')throw Error('İzibiz taslak isteğini doğrulamadı.');
  const transactionId=String(result.REQUEST_RETURN.INT_TXN_ID||'');
  try{return {accepted:true,transactionId,...await verifyStatus(fetcher,session,uuid)};}
  catch{return {accepted:true,verified:false,transactionId};}
}
