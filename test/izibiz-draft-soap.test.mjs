import test from 'node:test';
import assert from 'node:assert/strict';
import {loadDraftOnly} from '../server/izibiz-draft-soap.mjs';
const wrap=body=>`<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>${body}</soap:Body></soap:Envelope>`;
const login=wrap('<LoginResponse><SESSION_ID>test-session</SESSION_ID></LoginResponse>'),empty=wrap('<GetInvoiceResponse/>'),ok=wrap('<LoadInvoiceResponse><REQUEST_RETURN><RETURN_CODE>0</RETURN_CODE><INT_TXN_ID>123</INT_TXN_ID></REQUEST_RETURN></LoadInvoiceResponse>');
const args={username:'a&b',password:'x<y',xml:'<Invoice/>',recipient:'2222222222',issueDate:'2026-11-30',payableCents:15000};
test('Login, read-only duplicate lookup and LoadInvoice use the official endpoint',async()=>{const requests=[];const fetcher=async(url,options)=>{requests.push({url,...options});return new Response(requests.length===1?login:requests.length===2?empty:ok);};const result=await loadDraftOnly({...args,fetcher});assert.equal(requests.length,3);assert.equal(requests[0].url,'https://efaturaws.izibiz.com.tr/AuthenticationWS');assert(requests.slice(1).every(x=>x.url==='https://efaturaws.izibiz.com.tr/EInvoiceWS'));assert(requests[0].body.includes('a&amp;b'));assert(requests[0].body.includes('x&lt;y'));assert(requests[1].body.includes('GetInvoiceRequest'));assert(requests[1].body.includes('<DRAFT_FLAG>Y</DRAFT_FLAG>'));assert(requests[2].body.includes('LoadInvoiceRequest'));assert(requests.every(r=>!r.body.includes('SendInvoice')));assert.deepEqual(result,{accepted:true,verified:false,transactionId:'123'});});
test('An existing invoice with the same recipient, date and payable amount prevents a draft write',async()=>{let calls=0;const listing=wrap('<GetInvoiceResponse><INVOICE><HEADER><RECEIVER>2222222222</RECEIVER><ISSUE_DATE>2026-11-30</ISSUE_DATE><PAYABLE_AMOUNT currencyID="TRY">150.00</PAYABLE_AMOUNT></HEADER></INVOICE></GetInvoiceResponse>');const fetcher=async()=>new Response(++calls===1?login:listing);await assert.rejects(loadDraftOnly({...args,fetcher}),e=>e.duplicate===true);assert.equal(calls,2);});
test('Unverifiable existing records stop the request before a draft write',async()=>{let calls=0;const fetcher=async()=>new Response(++calls===1?login:wrap('<GetInvoiceResponse><INVOICE><HEADER><RECEIVER>2222222222</RECEIVER></HEADER></INVOICE></GetInvoiceResponse>'));await assert.rejects(loadDraftOnly({...args,fetcher}));assert.equal(calls,2);});
test('Success means verified only when Izibiz returns a draft status',async()=>{let calls=0;const fetcher=async()=>new Response(++calls===1?login:calls===2?empty:calls===3?ok:wrap('<GetInvoiceStatusResponse><INVOICE_STATUS UUID="bdbaf0ca-a65f-4a7b-9e59-8717f65e5141"><STATUS_CODE>102</STATUS_CODE></INVOICE_STATUS></GetInvoiceStatusResponse>'));const result=await loadDraftOnly({...args,uuid:'bdbaf0ca-a65f-4a7b-9e59-8717f65e5141',fetcher});assert.equal(result.verified,true);assert.equal(calls,4);});
test('Failed draft responses are never retried',async()=>{let calls=0;const fetcher=async()=>new Response(++calls===1?login:calls===2?empty:wrap('<LoadInvoiceResponse><ERROR_TYPE><ERROR_CODE>10013</ERROR_CODE></ERROR_TYPE></LoadInvoiceResponse>'));await assert.rejects(loadDraftOnly({...args,fetcher}));assert.equal(calls,3);});

test('Numbered and awaiting-number draft results are recognized only for the requested outgoing UUID',async()=>{
  const uuid='bdbaf0ca-a65f-4a7b-9e59-8717f65e5141';
  for(const [code,id,direction,expected] of [['140',uuid,'OUT',true],['141',uuid,'OUT',true],['140',uuid,'IN',false],['140','other','OUT',false],['137',uuid,'OUT',false]]){
    const replies=[login,empty,ok,wrap(`<GetInvoiceStatusResponse><INVOICE_STATUS UUID="${id}"><STATUS_CODE>${code}</STATUS_CODE><DIRECTION>${direction}</DIRECTION></INVOICE_STATUS></GetInvoiceStatusResponse>`)];
    const result=await loadDraftOnly({...args,uuid,fetcher:async()=>new Response(replies.shift())});
    assert.equal(result.verified,expected);
  }
});
test('A login or lookup rejection is identified before upload with a safe diagnostic',async()=>{
  const error=wrap('<LoginResponse><ERROR_TYPE><ERROR_CODE>10006</ERROR_CODE><ERROR_SHORT_DESC>private account information</ERROR_SHORT_DESC></ERROR_TYPE></LoginResponse>');
  await assert.rejects(loadDraftOnly({...args,fetcher:async()=>new Response(error)}),e=>e.beforeUpload===true&&e.message.includes('10006')&&!e.message.includes('private'));
});
test('Leading zeros survive comparison of an existing customer identifier',async()=>{
  const recipient='0123456789',listing=wrap(`<GetInvoiceResponse><INVOICE><HEADER><RECEIVER>${recipient}</RECEIVER><ISSUE_DATE>2026-11-30</ISSUE_DATE><PAYABLE_AMOUNT currencyID="TRY">150.0000</PAYABLE_AMOUNT></HEADER></INVOICE></GetInvoiceResponse>`);
  const replies=[login,listing];await assert.rejects(loadDraftOnly({...args,recipient,fetcher:async()=>new Response(replies.shift())}),e=>e.duplicate===true);
});
