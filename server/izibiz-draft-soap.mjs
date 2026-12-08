import {XMLParser,XMLValidator} from 'fast-xml-parser';

const AUTH='https://efaturaws.izibiz.com.tr/AuthenticationWS';
const INVOICE='https://efaturaws.izibiz.com.tr/EInvoiceWS';
const uuidPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const parser=new XMLParser({removeNSPrefix:true,ignoreAttributes:false,parseTagValue:false});
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const header=(session,transaction='')=>`<REQUEST_HEADER><SESSION_ID>${escape(session)}</SESSION_ID>${transaction?'<CLIENT_TXN_ID>'+escape(transaction)+'</CLIENT_TXN_ID>':''}<APPLICATION_NAME>SoyturkWorks</APPLICATION_NAME><COMPRESSED>N</COMPRESSED></REQUEST_HEADER>`;

// Only expose numeric provider codes. Fault text can contain invoice or account data.
async function request(fetcher,url,operation,fields,maxResponse=1_000_000){
  const body=`<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ei="http://schemas.i2i.com/ei/wsdl"><soap:Body><ei:${operation}Request>${fields}</ei:${operation}Request></soap:Body></soap:Envelope>`;
  const response=await fetcher(url,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(45000),headers:{'Content-Type':'text/xml; charset=utf-8',SOAPAction:'""'},body});
  const xml=await response.text();
  if(xml.length>maxResponse||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('İzibiz yanıtı okunamadı.');
  const soap=parser.parse(xml)?.Envelope?.Body,key=operation+'Response',result=soap?.[key];
  const fault=soap?.Fault,detail=fault?.detail;
  if(!response.ok||fault||!Object.hasOwn(soap||{},key)||result?.ERROR_TYPE){
    const code=result?.ERROR_TYPE?.ERROR_CODE||detail?.RequestFault?.ERROR_CODE||detail?.REQUEST_ERROR?.ERROR_CODE||detail?.ERROR_TYPE?.ERROR_CODE;
    const suffix=/^-?\d{1,10}$/.test(code||'')?' (kod '+code+')':'';
    const faultDetail=detail?.RequestFault||detail?.REQUEST_ERROR||detail?.ERROR_TYPE||{};
    const transaction=String(result?.ERROR_TYPE?.INTL_TXN_ID||result?.ERROR_TYPE?.INT_TXN_ID||faultDetail.INTL_TXN_ID||faultDetail.INT_TXN_ID||'');
    const reference=/^[A-Za-z0-9-]{1,80}$/.test(transaction)?transaction:'';
    throw Object.assign(Error('İzibiz işlemi doğrulanamadı.'),{providerCode:suffix,providerReference:reference});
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

const values=value=>value==null?[]:Array.isArray(value)?value:[value];
const textOf=value=>typeof value==='string'?value:typeof value?.['#text']==='string'?value['#text']:'';
const normalized=value=>textOf(value).normalize('NFKC').toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]+/gu,' ').trim();

function invoiceDetails(xml){
  if(!xml||xml.length>5_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('Fatura XML okunamadı.');
  const invoice=parser.parse(xml)?.Invoice;
  if(!invoice||Array.isArray(invoice))throw Error('Tek fatura bekleniyor.');
  const ssNumbers=new Set();
  function scan(field,value){
    if(['UBLExtensions','Signature','EmbeddedDocumentBinaryObject'].includes(field))return;
    if(Array.isArray(value)){for(const item of value)scan(field,item);return;}
    if(typeof value==='object'&&value){
      if(/^SS[ _-]*NO$/i.test(value['@_schemeID']||''))scan('ID','SS NO:'+textOf(value));
      for(const [key,child] of Object.entries(value))if(!key.startsWith('@_'))scan(key,child);
    }else if(typeof value==='string'){
      for(const token of value.matchAll(/\bSS[ _-]*NO\s*[:#]/gi)){
        const id=value.slice(token.index+token[0].length).match(/^\s*#?\s*([A-Z0-9][A-Z0-9/-]{0,63})(?=$|[\s#.,;)])/i);
        if(!id)throw Error('SS NO okunamadı.');
        ssNumbers.add(id[1].toUpperCase());
      }
    }
  }
  scan('Invoice',invoice);
  if(ssNumbers.size>1)throw Error('SS NO belirsiz.');
  const services=values(invoice.InvoiceLine).map(line=>{
    const name=normalized(line?.Item?.Name);
    if(!name)throw Error('Hizmet adı okunamadı.');
    const descriptions=values(line.Item.Description).map(normalized).filter(Boolean);
    const notes=values(line.Note).map(normalized).filter(Boolean);
    return {name,descriptions,notes};
  });
  return {uuid:textOf(invoice.UUID).toLowerCase(),ss:[...ssNumbers][0],services};
}

// Compare like fields only. A missing optional field cannot prove that two
// invoices describe different services. Sorting ignores provider line order.
function sameServices(left,right){
  if(!left.length||!right.length)throw Error('Hizmet bilgileri eksik.');
  const key=(lines,fields)=>JSON.stringify(lines.map(line=>JSON.stringify(fields.map(field=>line[field]))).sort());
  const fields=['name'];
  for(const field of ['descriptions','notes']){
    if([...left,...right].every(line=>line[field].length))fields.push(field);
  }
  if(key(left,fields)!==key(right,fields))return false;
  if(key(left,['name','descriptions','notes'])!==key(right,['name','descriptions','notes']))throw Error('Hizmet açıklamaları karşılaştırılamadı.');
  return true;
}

async function loadExistingDetails(fetcher,session,uuid){
  if(!uuidPattern.test(uuid||''))throw Error('Mevcut taslak kimliği eksik.');
  const key='<INVOICE_SEARCH_KEY><UUID>'+uuid+'</UUID><READ_INCLUDED>true</READ_INCLUDED><DIRECTION>OUT</DIRECTION><DRAFT_FLAG>Y</DRAFT_FLAG></INVOICE_SEARCH_KEY><HEADER_ONLY>N</HEADER_ONLY>';
  const result=await request(fetcher,INVOICE,'GetInvoice',header(session)+key,8_000_000);
  const item=result?.INVOICE,content=textOf(item?.CONTENT).replace(/\s/g,'');
  if(item?.['@_UUID']?.toLowerCase()!==uuid.toLowerCase()||!content||!/^[A-Za-z0-9+/]+={0,2}$/.test(content))throw Error('Mevcut taslak içeriği okunamadı.');
  const details=invoiceDetails(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(content,'base64')));
  if(details.uuid!==uuid.toLowerCase())throw Error('Mevcut taslak kimliği farklı.');
  return details;
}

async function checkExisting(fetcher,session,recipient,issueDate,payableCents,xml){
  const search=`<INVOICE_SEARCH_KEY><LIMIT>200</LIMIT><DATE_TYPE>ISSUE</DATE_TYPE><START_DATE>${issueDate}</START_DATE><END_DATE>${issueDate}</END_DATE><READ_INCLUDED>true</READ_INCLUDED><DIRECTION>OUT</DIRECTION><RECEIVER>${recipient}</RECEIVER><DRAFT_FLAG>Y</DRAFT_FLAG></INVOICE_SEARCH_KEY><HEADER_ONLY>Y</HEADER_ONLY>`;
  const listing=await request(fetcher,INVOICE,'GetInvoice',header(session)+search);
  const found=listing?.INVOICE,items=found===undefined?[]:Array.isArray(found)?found:[found];
  if(items.length>=200)throw Error('Sonuç sınırı aşıldı.');
  let incoming;
  for(const item of items){
    const h=item?.HEADER,amount=h?.PAYABLE_AMOUNT;
    if(h?.RECEIVER!==recipient||String(h.ISSUE_DATE||'').slice(0,10)!==issueDate||amount?.['@_currencyID']!=='TRY')throw Error('Kayıt başlığı doğrulanamadı.');
    const parts=/^(\d+)(?:\.(\d{1,2})0*)?$/.exec(amount['#text']||'');
    const cents=parts?Number(parts[1])*100+Number((parts[2]||'').padEnd(2,'0')):NaN;
    if(!Number.isSafeInteger(cents))throw Error('Tutar doğrulanamadı.');
    if(cents!==payableCents)continue;
    incoming??=invoiceDetails(xml);
    const existing=await loadExistingDetails(fetcher,session,item['@_UUID']);
    if(Boolean(incoming.ss)!==Boolean(existing.ss))throw Error('SS NO karşılaştırılamadı.');
    if(incoming.ss){
      if(incoming.ss!==existing.ss)continue;
    }else if(!sameServices(incoming.services,existing.services))continue;
    throw Object.assign(Error('Aynı alıcı, tarih, tutar ve '+(incoming.ss?'SS numarası':'hizmet açıklaması')+' ile kayıt var.'),{duplicate:true});
  }
}

export async function loadDraftOnly({username,password,xml,uuid,recipient,issueDate,payableCents,fetcher=fetch}){
  if(!username||!password||typeof xml!=='string'||!xml||Buffer.byteLength(xml)>5_000_000||!/^\d{10,11}$/.test(recipient||'')||!/^\d{4}-\d{2}-\d{2}$/.test(issueDate||'')||!Number.isSafeInteger(payableCents)||payableCents<=0)throw Error('Taslak isteği geçersiz.');
  let session,stage='İzibiz oturumu açılamadı';
  try{
    session=await login({username,password,fetcher});
    stage='İzibiz’deki mevcut faturalar kontrol edilemedi';
    await checkExisting(fetcher,session,recipient,issueDate,payableCents,xml);
  }catch(error){
    if(error.duplicate)throw error;
    throw Object.assign(Error(stage+(error.providerCode||'')+'. Taslak yüklemesi başlamadı.'),{beforeUpload:true});
  }
  // Once the write may have reached the provider, its lock must survive any error.
  const content=Buffer.from(xml,'utf8').toString('base64');
  let result;
  try{
    result=await request(fetcher,INVOICE,'LoadInvoice',header(session,uuid)+`<INVOICE><CONTENT>${content}</CONTENT></INVOICE>`);
    if(result?.REQUEST_RETURN?.RETURN_CODE!=='0')throw Error('İzibiz taslak isteğini doğrulamadı.');
  }catch(uploadError){
    // A failed response can arrive after the write. Query the same UUID once.
    if(uuidPattern.test(uuid||'')){
      const status=await verifyStatus(fetcher,session,uuid).catch(()=>null);
      if(status?.verified)return {accepted:true,...status};
    }
    throw uploadError;
  }
  const transactionId=String(result.REQUEST_RETURN.INT_TXN_ID||'');
  try{return {accepted:true,transactionId,...await verifyStatus(fetcher,session,uuid)};}
  catch{return {accepted:true,verified:false,transactionId};}
}
