import test from 'node:test';
import assert from 'node:assert/strict';
import {loadDraftOnly} from '../server/izibiz-draft-soap.mjs';
const wrap=body=>`<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>${body}</soap:Body></soap:Envelope>`;
const login=wrap('<LoginResponse><SESSION_ID>test-session</SESSION_ID></LoginResponse>'),empty=wrap('<GetInvoiceResponse/>'),ok=wrap('<LoadInvoiceResponse><REQUEST_RETURN><RETURN_CODE>0</RETURN_CODE><INT_TXN_ID>123</INT_TXN_ID></REQUEST_RETURN></LoadInvoiceResponse>');
const args={username:'a&b',password:'x<y',xml:'<Invoice/>',recipient:'2222222222',issueDate:'2026-11-30',payableCents:15000};
test('Login, read-only duplicate lookup and LoadInvoice use the official endpoint',async()=>{const requests=[];const fetcher=async(url,options)=>{requests.push({url,...options});return new Response(requests.length===1?login:requests.length===2?empty:ok);};const result=await loadDraftOnly({...args,fetcher});assert.equal(requests.length,3);assert.equal(requests[0].url,'https://efaturaws.izibiz.com.tr/AuthenticationWS');assert(requests.slice(1).every(x=>x.url==='https://efaturaws.izibiz.com.tr/EInvoiceWS'));assert(requests[0].body.includes('a&amp;b'));assert(requests[0].body.includes('x&lt;y'));assert(requests[1].body.includes('GetInvoiceRequest'));assert(requests[1].body.includes('<DRAFT_FLAG>Y</DRAFT_FLAG>'));assert(requests[2].body.includes('LoadInvoiceRequest'));assert(requests.every(r=>!r.body.includes('SendInvoice')));assert.deepEqual(result,{accepted:true,verified:false,transactionId:'123'});});
const existingUuid='bdbaf0ca-a65f-4a7b-9e59-8717f65e5141';
test('A lost upload acknowledgement is reconciled by UUID without a second upload',async()=>{
  const requests=[];
  const replies=[login,empty,wrap('<LoadInvoiceResponse><ERROR_TYPE><ERROR_CODE>-1</ERROR_CODE></ERROR_TYPE></LoadInvoiceResponse>'),wrap(`<GetInvoiceStatusResponse><INVOICE_STATUS UUID="${existingUuid}"><STATUS_CODE>102</STATUS_CODE><DIRECTION>OUT</DIRECTION></INVOICE_STATUS></GetInvoiceStatusResponse>`)];
  const result=await loadDraftOnly({...args,uuid:existingUuid,fetcher:async(_,options)=>{requests.push(options.body);return new Response(replies.shift());}});
  assert.equal(result.verified,true);
  assert.equal(requests.filter(xml=>xml.includes('LoadInvoiceRequest')).length,1);
  assert(requests[2].includes('<CLIENT_TXN_ID>'+existingUuid+'</CLIENT_TXN_ID>'));
  assert(requests[3].includes('GetInvoiceStatusRequest'));
});
const xmlFor=(ss,service)=>`<Invoice><UUID>${existingUuid}</UUID>${ss?`<OrderReference><ID>SS NO:#${ss}#</ID></OrderReference>`:''}<InvoiceLine><Item><Name>Yazılım</Name><Description>${service}</Description></Item></InvoiceLine></Invoice>`;
const headerFor=(recipient,amount='150.00')=>wrap(`<GetInvoiceResponse><INVOICE UUID="${existingUuid}"><HEADER><RECEIVER>${recipient}</RECEIVER><ISSUE_DATE>2026-11-30</ISSUE_DATE><PAYABLE_AMOUNT currencyID="TRY">${amount}</PAYABLE_AMOUNT></HEADER></INVOICE></GetInvoiceResponse>`);
const detailFor=xml=>wrap(`<GetInvoiceResponse><INVOICE UUID="${existingUuid}"><CONTENT>${Buffer.from(xml).toString('base64')}</CONTENT></INVOICE></GetInvoiceResponse>`);
test('Same-header drafts compare purchase orders, or service descriptions when neither has an order',async()=>{
  for(const [oldSs,newSs,oldService,newService,outcome] of [
    ['001','002','HBYS','HBYS','allowed'],['001','001','HBYS','PACS','duplicate'],
    ['','','HBYS','PACS','allowed'],['','','HBYS',' hbys ','duplicate'],
    ['','002','HBYS','PACS','beforeUpload']
  ]){
    const replies=[login,headerFor(args.recipient),detailFor(xmlFor(oldSs,oldService)),ok],calls=[];
    const operation=loadDraftOnly({...args,xml:xmlFor(newSs,newService),fetcher:async(_,opts)=>{calls.push(opts.body);return new Response(replies.shift());}});
    if(outcome==='allowed')assert.equal((await operation).accepted,true);
    else await assert.rejects(operation,e=>e[outcome]===true);
    assert(calls[2].includes('<UUID>'+existingUuid+'</UUID>')&&calls[2].includes('<HEADER_ONLY>N</HEADER_ONLY>'));
    assert.equal(calls.filter(body=>body.includes('LoadInvoiceRequest')).length,outcome==='allowed'?1:0);
  }
});
test('Unverifiable existing records stop the request before a draft write',async()=>{let calls=0;const fetcher=async()=>new Response(++calls===1?login:wrap('<GetInvoiceResponse><INVOICE><HEADER><RECEIVER>2222222222</RECEIVER></HEADER></INVOICE></GetInvoiceResponse>'));await assert.rejects(loadDraftOnly({...args,fetcher}));assert.equal(calls,2);});
test('Success means verified only when Izibiz returns a draft status',async()=>{let calls=0;const fetcher=async()=>new Response(++calls===1?login:calls===2?empty:calls===3?ok:wrap('<GetInvoiceStatusResponse><INVOICE_STATUS UUID="bdbaf0ca-a65f-4a7b-9e59-8717f65e5141"><STATUS_CODE>102</STATUS_CODE></INVOICE_STATUS></GetInvoiceStatusResponse>'));const result=await loadDraftOnly({...args,uuid:'bdbaf0ca-a65f-4a7b-9e59-8717f65e5141',fetcher});assert.equal(result.verified,true);assert.equal(calls,4);});
test('Failed draft responses are never retried',async()=>{let calls=0;const fetcher=async()=>new Response(++calls===1?login:calls===2?empty:wrap('<LoadInvoiceResponse><ERROR_TYPE><ERROR_CODE>10013</ERROR_CODE></ERROR_TYPE></LoadInvoiceResponse>'));await assert.rejects(loadDraftOnly({...args,fetcher}));assert.equal(calls,3);});
test('Failed uploads retain only a safe provider transaction reference',async()=>{
  for(const [reference,expected] of [['TXN-123','TXN-123'],['private account information','']]){
    let calls=0;
    const fetcher=async()=>new Response(++calls===1?login:calls===2?empty:wrap(`<LoadInvoiceResponse><ERROR_TYPE><ERROR_CODE>-1</ERROR_CODE><INTL_TXN_ID>${reference}</INTL_TXN_ID><ERROR_SHORT_DESC>private account information</ERROR_SHORT_DESC></ERROR_TYPE></LoadInvoiceResponse>`));
    await assert.rejects(loadDraftOnly({...args,fetcher}),error=>error.providerCode===' (kod -1)'&&error.providerReference===expected&&!error.message.includes('private'));
    assert.equal(calls,3);
  }
});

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
  const recipient='0123456789',xml=xmlFor('001','HBYS');
  const replies=[login,headerFor(recipient,'150.0000'),detailFor(xml)];
  await assert.rejects(loadDraftOnly({...args,xml,recipient,fetcher:async()=>new Response(replies.shift())}),e=>e.duplicate===true);
});
