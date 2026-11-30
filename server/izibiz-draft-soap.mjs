import {XMLParser,XMLValidator} from 'fast-xml-parser';

// Not exposed as an application route: callers must first implement durable
// idempotency, independently validate the source and verify the draft status.
const ENDPOINT='https://efaturaws.izibiz.com.tr/EInvoiceWS';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const envelope=body=>`<?xml version="1.0" encoding="UTF-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ei="http://schemas.i2i.com/ei/wsdl"><soap:Body>${body}</soap:Body></soap:Envelope>`;
const parse=xml=>{if(typeof xml!=='string'||xml.length>1_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('İzibiz yanıtı doğrulanamadı.');const data=new XMLParser({removeNSPrefix:true,ignoreAttributes:false}).parse(xml);const body=data?.Envelope?.Body;if(!body||body.Fault)throw Error('İzibiz işlemi kabul etmedi.');return body;};
async function request(fetcher,body){
  const response=await fetcher(ENDPOINT,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(45000),headers:{'Content-Type':'text/xml; charset=utf-8','SOAPAction':'""'},body:envelope(body)});
  if(!response.ok)throw Error('İzibiz işlemi doğrulanamadı.');return parse(await response.text());
}
export async function loadDraftOnly({username,password,xml,uuid,recipient,issueDate,payableCents,fetcher=fetch}){
  if(typeof username!=='string'||!username||username.length>200||typeof password!=='string'||!password||password.length>500||typeof xml!=='string'||!xml||Buffer.byteLength(xml)>5_000_000||!/^\d{10,11}$/.test(recipient||'')||!/^\d{4}-\d{2}-\d{2}$/.test(issueDate||'')||!Number.isSafeInteger(payableCents)||payableCents<=0)throw Error('Taslak isteği geçersiz.');
  const login=await request(fetcher,`<ei:LoginRequest><REQUEST_HEADER><SESSION_ID>0</SESSION_ID><APPLICATION_NAME>SoyturkWorks</APPLICATION_NAME></REQUEST_HEADER><USER_NAME>${escape(username)}</USER_NAME><PASSWORD>${escape(password)}</PASSWORD></ei:LoginRequest>`);
  const session=login.LoginResponse?.SESSION_ID;
  if(typeof session!=='string'||!session||login.LoginResponse?.ERROR_TYPE)throw Error('İzibiz oturumu doğrulanamadı.');
  // Query includes existing drafts and issued invoices. A matching recipient,
  // date and payable amount requires review before any write is attempted.
  const listing=await request(fetcher,`<ei:GetInvoiceRequest><REQUEST_HEADER><SESSION_ID>${escape(session)}</SESSION_ID><APPLICATION_NAME>SoyturkWorks</APPLICATION_NAME><COMPRESSED>N</COMPRESSED></REQUEST_HEADER><INVOICE_SEARCH_KEY><LIMIT>200</LIMIT><START_DATE>${escape(issueDate)}</START_DATE><END_DATE>${escape(issueDate)}</END_DATE><READ_INCLUDED>true</READ_INCLUDED><DIRECTION>OUT</DIRECTION><RECEIVER>${escape(recipient)}</RECEIVER><DRAFT_FLAG>Y</DRAFT_FLAG></INVOICE_SEARCH_KEY><HEADER_ONLY>Y</HEADER_ONLY></ei:GetInvoiceRequest>`);
  if(!Object.hasOwn(listing,'GetInvoiceResponse')||listing.GetInvoiceResponse?.ERROR_TYPE)throw Error('İzibiz mevcut faturaları doğrulayamadı.');
  const found=listing.GetInvoiceResponse?.INVOICE,items=found===undefined?[]:Array.isArray(found)?found:[found];
  if(items.length>=200)throw Error('İzibiz kayıt listesi sınırı aşıldı.');
  for(const item of items){
    const header=item?.HEADER,amount=header?.PAYABLE_AMOUNT,currency=amount?.['@_currencyID'],value=typeof amount==='object'?amount?.['#text']:amount;
    if(!header||String(header.RECEIVER||'')!==recipient||String(header.ISSUE_DATE||'').slice(0,10)!==issueDate||currency!=='TRY'||!/^\d+(?:\.\d{1,2})?$/.test(String(value??'')))throw Error('İzibiz kayıtları güvenle karşılaştırılamadı.');
    const n=Number(value);if(!Number.isFinite(n)||!Number.isSafeInteger(Math.round(n*100)))throw Error('İzibiz tutarı doğrulanamadı.');
    if(Math.round(n*100)===payableCents)throw Object.assign(new Error('İzibiz’de aynı alıcı, tarih ve tutarda kayıt var. Tekrar oluşturulmadı.'),{duplicate:true});
  }
  const content=Buffer.from(xml,'utf8').toString('base64');
  // Do not retry this call on timeout: the remote result may be unknown.
  const result=await request(fetcher,`<ei:LoadInvoiceRequest><REQUEST_HEADER><SESSION_ID>${escape(session)}</SESSION_ID><APPLICATION_NAME>SoyturkWorks</APPLICATION_NAME><COMPRESSED>N</COMPRESSED></REQUEST_HEADER><INVOICE><CONTENT>${content}</CONTENT></INVOICE></ei:LoadInvoiceRequest>`);
  const response=result.LoadInvoiceResponse;
  if(!response||response.ERROR_TYPE||String(response.REQUEST_RETURN?.RETURN_CODE)!=='0')throw Error('İzibiz taslak isteğini doğrulamadı.');
  const transactionId=String(response.REQUEST_RETURN?.INT_TXN_ID||'');
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uuid||''))return {accepted:true,verified:false,transactionId};
  try{
    const status=await request(fetcher,`<ei:GetInvoiceStatusRequest><REQUEST_HEADER><SESSION_ID>${escape(session)}</SESSION_ID><APPLICATION_NAME>SoyturkWorks</APPLICATION_NAME></REQUEST_HEADER><INVOICE UUID="${escape(uuid)}"/></ei:GetInvoiceStatusRequest>`);
    const item=status.GetInvoiceStatusResponse?.INVOICE_STATUS,code=String(item?.STATUS_CODE??'');
    return {accepted:true,verified:!!item&&!status.GetInvoiceStatusResponse?.ERROR_TYPE&&String(item['@_UUID']||'').toLowerCase()===uuid.toLowerCase()&&['100','101','102'].includes(code),statusCode:code,transactionId};
  }catch{return {accepted:true,verified:false,transactionId};}
}
