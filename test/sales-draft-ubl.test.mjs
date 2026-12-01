import test from 'node:test';
import assert from 'node:assert/strict';
import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {prepareInvoiceDraft} from '../server/sales-draft-ubl.mjs';

const xml=`<?xml version="1.0"?><Invoice xmlns="urn:invoice" xmlns:cbc="urn:cbc" xmlns:cac="urn:cac" xmlns:ext="urn:ext" xmlns:ds="urn:ds"><ext:UBLExtensions><ext:UBLExtension><ext:ExtensionContent><ds:Signature>OLD-SIGNATURE</ds:Signature></ext:ExtensionContent></ext:UBLExtension></ext:UBLExtensions><cbc:ID>OLD2026000000001</cbc:ID><cbc:UUID>old-uuid</cbc:UUID><cbc:IssueDate>2026-10-28</cbc:IssueDate><cbc:InvoiceTypeCode>SATIS</cbc:InvoiceTypeCode><cbc:DocumentCurrencyCode>TRY</cbc:DocumentCurrencyCode><cbc:Note>OLD NOTE</cbc:Note><cac:Signature><cbc:ID>OLD SIGNATURE</cbc:ID></cac:Signature><cac:AccountingSupplierParty><cbc:ID>SELLER</cbc:ID></cac:AccountingSupplierParty><cac:AccountingCustomerParty><cbc:ID>BUYER</cbc:ID></cac:AccountingCustomerParty><cac:TaxTotal><cbc:TaxAmount>20.00</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount>100.00</cbc:TaxableAmount><cbc:TaxAmount>20.00</cbc:TaxAmount><cbc:Percent>20</cbc:Percent><cac:TaxCategory><cac:TaxScheme><cbc:TaxTypeCode>0015</cbc:TaxTypeCode></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal><cac:LegalMonetaryTotal><cbc:LineExtensionAmount>100.00</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount>100.00</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount>120.00</cbc:TaxInclusiveAmount><cbc:PayableAmount>120.00</cbc:PayableAmount></cac:LegalMonetaryTotal><cac:InvoiceLine><cbc:InvoicedQuantity>1</cbc:InvoicedQuantity><cbc:LineExtensionAmount>100.00</cbc:LineExtensionAmount><cac:TaxTotal><cbc:TaxAmount>20.00</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount>100.00</cbc:TaxableAmount><cbc:TaxAmount>20.00</cbc:TaxAmount><cbc:Percent>20</cbc:Percent></cac:TaxSubtotal></cac:TaxTotal><cac:Item><cbc:Name>OLD</cbc:Name></cac:Item><cac:Price><cbc:PriceAmount>100.00</cbc:PriceAmount></cac:Price></cac:InvoiceLine></Invoice>`;
const input={issueDate:'2026-11-30',uuid:'bdbaf0ca-a65f-4a7b-9e59-8717f65e5141',amountCents:12550,description:'HBYS BAKIM',notes:['Deneme notu']};
test('Draft preparation clears old invoice identity and signature, retains parties and calculates totals',()=>{const out=prepareInvoiceDraft(xml,input);assert.equal(XMLValidator.validate(out),true);assert(!out.includes('OLD2026'));assert(!out.includes('OLD-SIGNATURE'));const i=new XMLParser().parse(out).Invoice;assert.equal(i['cbc:UUID'],input.uuid);assert.equal(i['cbc:IssueDate'],input.issueDate);assert.equal(i['cac:AccountingCustomerParty']['cbc:ID'],'BUYER');assert.equal(i['cac:TaxTotal']['cbc:TaxAmount'],25.1);assert.equal(i['cac:LegalMonetaryTotal']['cbc:PayableAmount'],150.6);});
test('Unsupported invoice structures and unsafe input fail closed',()=>{assert.throws(()=>prepareInvoiceDraft(xml.replace('SATIS','TEVKIFAT'),input));assert.throws(()=>prepareInvoiceDraft(xml.replace('<cbc:InvoicedQuantity>1','<cbc:InvoicedQuantity>2'),input));assert.throws(()=>prepareInvoiceDraft(xml,{...input,uuid:'old-uuid'}));assert.throws(()=>prepareInvoiceDraft('<!DOCTYPE Invoice><Invoice/>',input));});
test('Source service description, notes and time remain unchanged',()=>{const source=xml.replace('<cbc:InvoiceTypeCode>','<cbc:IssueTime>11:31:03</cbc:IssueTime><cbc:InvoiceTypeCode>');const i=new XMLParser().parse(prepareInvoiceDraft(source,input)).Invoice;assert.equal(i['cbc:IssueTime'],'11:31:03');assert.equal(i['cbc:Note'],'OLD NOTE');assert.equal(i['cac:InvoiceLine']['cac:Item']['cbc:Name'],'OLD');});

test('Withholding uses the XML scheme and deducts the retained share of VAT from payable',()=>{
  const retention='<cac:WithholdingTaxTotal><cbc:TaxAmount>14.00</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount>20.00</cbc:TaxableAmount><cbc:TaxAmount>14.00</cbc:TaxAmount><cbc:Percent>70</cbc:Percent><cac:TaxCategory><cac:TaxScheme><cbc:TaxTypeCode>603</cbc:TaxTypeCode></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:WithholdingTaxTotal>';
  const source=xml.replaceAll('<cbc:Percent>20<','<cbc:Percent>20.00<').replace('SATIS','TEVKIFAT').replaceAll('</cac:TaxTotal>','</cac:TaxTotal>'+retention);
  const out=new XMLParser().parse(prepareInvoiceDraft(source,input)).Invoice;
  assert.equal(out['cac:WithholdingTaxTotal']['cbc:TaxAmount'],17.57);
  assert.equal(out['cac:LegalMonetaryTotal']['cbc:PayableAmount'],133.03);
  assert.equal(out['cac:InvoiceLine']['cac:WithholdingTaxTotal']['cbc:TaxAmount'],17.57);
  assert.throws(()=>prepareInvoiceDraft(source.replace('603','616'),input));
});
test('Two reviewed lines keep their sequence, individual services and rounded VAT',()=>{
  const line=xml.match(/<cac:InvoiceLine>[\s\S]*?<\/cac:InvoiceLine>/)[0];
  const source=xml.replace(line,line+line.replace('<cbc:Name>OLD','<cbc:Name>SECOND'));
  const docs=new XMLParser().parse(prepareInvoiceDraft(source,{...input,lineAmounts:[5023,7527]})).Invoice;
  assert.deepEqual(docs['cac:InvoiceLine'].map(l=>l['cac:Item']['cbc:Name']),['OLD','SECOND']);
  assert.deepEqual(docs['cac:InvoiceLine'].map(l=>l['cbc:LineExtensionAmount']),[50.23,75.27]);
  assert.equal(docs['cac:TaxTotal']['cbc:TaxAmount'],25.1);
  assert.throws(()=>prepareInvoiceDraft(source,input));
  assert.throws(()=>prepareInvoiceDraft(source,{...input,lineAmounts:[5023,7526]}));
});

test('Only the confirmed order SS NO changes when the Excel number changes',()=>{
  const source=xml.replace('<cac:AccountingSupplierParty>','<cac:OrderReference><cbc:ID>#SSNO:00012#</cbc:ID></cac:OrderReference><cac:AccountingSupplierParty>');
  const revised={...input,issueDate:'2027-01-01',referenceSsno:'00012',excelSsno:'00037',ssnoChangeReviewed:true};
  const result=prepareInvoiceDraft(source,revised);
  assert.match(result,/#SSNO:00037#/);
  assert.doesNotMatch(result,/#SSNO:00012#/);
  assert.throws(()=>prepareInvoiceDraft(source,{...revised,ssnoChangeReviewed:false}));
  assert.throws(()=>prepareInvoiceDraft(source,{...revised,excelSsno:''}));
  assert.throws(()=>prepareInvoiceDraft(source.replace('OLD NOTE','#SSNO:00012#'),revised));
  assert.throws(()=>prepareInvoiceDraft(source,{...revised,referenceSsno:'00222'}));
});
