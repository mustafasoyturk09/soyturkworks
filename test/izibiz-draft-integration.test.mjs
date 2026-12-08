import test from 'node:test';
import assert from 'node:assert/strict';
import {IzibizConnector} from '../server/izibiz.mjs';
const wrap=body=>`<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>${body}</soap:Body></soap:Envelope>`;
const party=id=>`<cac:Party><cac:PartyIdentification><cbc:ID schemeID="VKN">${id}</cbc:ID></cac:PartyIdentification></cac:Party>`;
const sub=`<cac:TaxSubtotal><cbc:TaxableAmount>100.00</cbc:TaxableAmount><cbc:TaxAmount>20.00</cbc:TaxAmount><cbc:Percent>20</cbc:Percent><cac:TaxCategory><cac:TaxScheme><cbc:TaxTypeCode>0015</cbc:TaxTypeCode></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal>`;
const tax=`<cac:TaxTotal><cbc:TaxAmount>20.00</cbc:TaxAmount>${sub}</cac:TaxTotal>`;
const source=`<Invoice xmlns="urn:invoice" xmlns:cbc="urn:cbc" xmlns:cac="urn:cac" xmlns:ext="urn:ext"><ext:UBLExtensions><ext:UBLExtension><ext:ExtensionContent><Signature>old</Signature></ext:ExtensionContent></ext:UBLExtension></ext:UBLExtensions><cbc:ID>ABC2026000000001</cbc:ID><cbc:UUID>old</cbc:UUID><cbc:IssueDate>2026-10-28</cbc:IssueDate><cbc:InvoiceTypeCode>SATIS</cbc:InvoiceTypeCode><cbc:DocumentCurrencyCode>TRY</cbc:DocumentCurrencyCode><cac:AccountingSupplierParty>${party('1111111111')}</cac:AccountingSupplierParty><cac:AccountingCustomerParty>${party('2222222222')}</cac:AccountingCustomerParty>${tax}<cac:LegalMonetaryTotal><cbc:LineExtensionAmount>100.00</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount>100.00</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount>120.00</cbc:TaxInclusiveAmount><cbc:PayableAmount>120.00</cbc:PayableAmount></cac:LegalMonetaryTotal><cac:InvoiceLine><cbc:InvoicedQuantity>1</cbc:InvoicedQuantity><cbc:LineExtensionAmount>100.00</cbc:LineExtensionAmount>${tax}<cac:Item><cbc:Name>HBYS</cbc:Name></cac:Item><cac:Price><cbc:PriceAmount>100.00</cbc:PriceAmount></cac:Price></cac:InvoiceLine></Invoice>`;
const body={sourceXml:source,sourceInvoice:'ABC2026000000001',customerVkn:'2222222222',issueDate:'2026-11-30',amountCents:12500,confirmed:true};
test('Draft route checks the seller and buyer, calls only LoadInvoice and locks repeated requests',async()=>{const values=new Map(),storage={get:async k=>values.get(k),put:async(k,v)=>values.set(k,v),transaction:fn=>fn({get:async k=>values.get(k),put:async(k,v)=>values.set(k,v)})};let calls=0;const fetcher=async(_url,opts)=>{calls++;if(calls===1)return new Response(wrap('<LoginResponse><SESSION_ID>test-session</SESSION_ID></LoginResponse>'));if(calls===2){assert(opts.body.includes('GetInvoiceRequest'));return new Response(wrap('<GetInvoiceResponse/>'));}if(calls===3){assert(opts.body.includes('LoadInvoiceRequest'));assert(!opts.body.includes('SendInvoice'));return new Response(wrap('<LoadInvoiceResponse><REQUEST_RETURN><RETURN_CODE>0</RETURN_CODE></REQUEST_RETURN></LoadInvoiceResponse>'));}const uuid=opts.body.match(/INVOICE UUID="([^"]+)"/)[1];return new Response(wrap(`<GetInvoiceStatusResponse><INVOICE_STATUS UUID="${uuid}"><STATUS_CODE>102</STATUS_CODE></INVOICE_STATUS></GetInvoiceStatusResponse>`));};const connector=new IzibizConnector({storage,key:Buffer.alloc(32,1).toString('base64url'),fetcher});const config={username:'test',password:'test',identifier:'1111111111',revision:'test'};await storage.put('izibiz:config:PUSULA',connector.seal('PUSULA',config));await assert.rejects(connector.handle('PUSULA','draft','POST',{...body,customerVkn:'3333333333'}));assert.equal(calls,0);const response=await connector.handle('PUSULA','draft','POST',body);assert.equal((await response.json()).state,'verified');await assert.rejects(connector.handle('PUSULA','draft','POST',body));assert.equal(calls,4);});
test('Draft status is read only and never calls Izibiz or creates a lock',async()=>{const values=new Map(),storage={get:async k=>values.get(k),put:async(k,v)=>values.set(k,v)},connector=new IzibizConnector({storage,key:Buffer.alloc(32,1).toString('base64url'),fetcher:()=>{throw Error('Unexpected remote call');}});const r=await connector.handle('PUSULA','draft-status','POST',{sourceInvoice:'ABC2026000000001',period:'2026-11'});assert.deepEqual(await r.json(),{state:'none',connected:false});assert.equal(values.size,0);});

test('A failed upload reports the provider reference without exposing its free-form details or retrying',async()=>{
  const values=new Map(),storage={get:async k=>values.get(k),put:async(k,v)=>values.set(k,v)};
  storage.transaction=fn=>fn(storage);
  let calls=0;
  const fetcher=async()=>new Response(++calls===1?wrap('<LoginResponse><SESSION_ID>test</SESSION_ID></LoginResponse>'):calls===2?wrap('<GetInvoiceResponse/>'):wrap('<LoadInvoiceResponse><ERROR_TYPE><ERROR_CODE>-1</ERROR_CODE><INTL_TXN_ID>TXN-123</INTL_TXN_ID><ERROR_SHORT_DESC>private account information</ERROR_SHORT_DESC></ERROR_TYPE></LoadInvoiceResponse>'));
  const connector=new IzibizConnector({storage,key:Buffer.alloc(32,1).toString('base64url'),fetcher});
  await storage.put('izibiz:config:PUSULA',connector.seal('PUSULA',{username:'test',password:'test',identifier:'1111111111',revision:'test'}));
  const response=await connector.handle('PUSULA','draft','POST',body),result=await response.json();
  assert.equal(response.status,502);assert.equal(result.state,'unknown');assert.match(result.error,/TXN-123/);assert.doesNotMatch(result.error,/private/);assert.equal(calls,3);
});

test('Two sources with equal buyer, date and total save distinct SS orders and reject repeats',async()=>{
  const records=new Map(),drafts=new Map(),writes=[];
  const storage={get:async key=>records.get(key),put:async(key,value)=>records.set(key,value)};
  storage.transaction=fn=>fn(storage);
  const fetcher=async(_,opts)=>{
    const req=opts.body;
    let reply;
    if(req.includes('LoginRequest'))reply='<LoginResponse><SESSION_ID>test</SESSION_ID></LoginResponse>';
    else if(req.includes('GetInvoiceRequest')){
      let entries='';
      if(req.includes('<HEADER_ONLY>Y')){
        for(const uuid of drafts.keys())entries+=`<INVOICE UUID="${uuid}"><HEADER><RECEIVER>2222222222</RECEIVER><ISSUE_DATE>2026-11-30</ISSUE_DATE><PAYABLE_AMOUNT currencyID="TRY">150.00</PAYABLE_AMOUNT></HEADER></INVOICE>`;
      }else{
        const uuid=req.match(/<UUID>([^<]+)<\/UUID>/)[1];
        entries=`<INVOICE UUID="${uuid}"><CONTENT>${drafts.get(uuid)}</CONTENT></INVOICE>`;
      }
      reply='<GetInvoiceResponse>'+entries+'</GetInvoiceResponse>';
    }else if(req.includes('LoadInvoiceRequest')){
      const content=req.match(/<CONTENT>([^<]+)<\/CONTENT>/)[1],xml=Buffer.from(content,'base64').toString('utf8');
      const uuid=xml.match(/<cbc:UUID>([^<]+)<\/cbc:UUID>/)[1];
      writes.push(xml);drafts.set(uuid,content);
      reply='<LoadInvoiceResponse><REQUEST_RETURN><RETURN_CODE>0</RETURN_CODE></REQUEST_RETURN></LoadInvoiceResponse>';
    }else{
      assert(req.includes('GetInvoiceStatusRequest'));
      const uuid=req.match(/UUID="([^"]+)"/)[1];
      reply=`<GetInvoiceStatusResponse><INVOICE_STATUS UUID="${uuid}"><STATUS_CODE>102</STATUS_CODE></INVOICE_STATUS></GetInvoiceStatusResponse>`;
    }
    return new Response(wrap(reply));
  };
  const connector=new IzibizConnector({storage,key:Buffer.alloc(32,1).toString('base64url'),fetcher});
  await storage.put('izibiz:config:PUSULA',connector.seal('PUSULA',{username:'test',password:'test',identifier:'1111111111',revision:'test'}));
  const input=(id,ss)=>({...body,sourceInvoice:id,sourceXml:source.replace(body.sourceInvoice,id).replace('<cac:AccountingSupplierParty>',`<cac:OrderReference><cbc:ID>SS NO:#${ss}#</cbc:ID></cac:OrderReference><cac:AccountingSupplierParty>`),excelSsno:ss,referenceSsno:ss});
  const first=input('ABC2026000000001','001'),second=input('ABC2026000000002','002');
  for(const item of [first,second])assert.equal((await (await connector.handle('PUSULA','draft','POST',item)).json()).state,'verified');
  await assert.rejects(connector.handle('PUSULA','draft','POST',first));
  const duplicate=await connector.handle('PUSULA','draft','POST',input('ABC2026000000003','001'));
  assert.equal((await duplicate.json()).state,'duplicate');
  assert.equal(writes.length,2);
  assert(writes[0].includes('SS NO:#001#')&&writes[1].includes('SS NO:#002#'));
});
