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
export async function loadDraftOnly({username,password,xml,uuid,fetcher=fetch}){
  if(typeof username!=='string'||!username||username.length>200||typeof password!=='string'||!password||password.length>500||typeof xml!=='string'||!xml||Buffer.byteLength(xml)>5_000_000)throw Error('Taslak isteği geçersiz.');
  const login=await request(fetcher,`<ei:LoginRequest><REQUEST_HEADER><SESSION_ID>0</SESSION_ID><APPLICATION_NAME>SoyturkWorks</APPLICATION_NAME></REQUEST_HEADER><USER_NAME>${escape(username)}</USER_NAME><PASSWORD>${escape(password)}</PASSWORD></ei:LoginRequest>`);
  const session=login.LoginResponse?.SESSION_ID;
  if(typeof session!=='string'||!session||login.LoginResponse?.ERROR_TYPE)throw Error('İzibiz oturumu doğrulanamadı.');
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
