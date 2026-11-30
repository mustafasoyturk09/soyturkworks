import {XMLParser,XMLBuilder,XMLValidator} from 'fast-xml-parser';

export function sourceInvoiceIdentity(xml){
  if(typeof xml!=='string'||xml.length>5_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('Kaynak XML geçersiz.');
  const obj=new XMLParser({ignoreAttributes:false,parseTagValue:false,trimValues:true}).parse(xml),root=obj.Invoice;
  if(!root||Object.keys(obj).filter(x=>x!=='?xml').length!==1)throw Error('Tek bir UBL fatura gerekli.');
  const val=v=>typeof v==='object'?v?.['#text']:v;
  const identifier=party=>{const ids=party?.['cac:Party']?.['cac:PartyIdentification'],list=Array.isArray(ids)?ids:[ids];const matches=list.map(x=>x?.['cbc:ID']).filter(x=>x&&typeof x==='object'&&/^(VKN|TCKN)$/i.test(x['@_schemeID']||'')).map(val);return matches.length===1&&/^\d{10,11}$/.test(matches[0])?matches[0]:'';};
  const supplier=identifier(root['cac:AccountingSupplierParty']),customer=identifier(root['cac:AccountingCustomerParty']);
  const id=String(val(root['cbc:ID'])||''),date=String(val(root['cbc:IssueDate'])||''),currency=String(val(root['cbc:DocumentCurrencyCode'])||'');
  if(!supplier||!customer||!/^[A-Za-z0-9]{16}$/.test(id)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||currency!=='TRY')throw Error('Kaynak fatura kimliği doğrulanamadı.');
  return {supplier,customer,id,date,currency};
}
export function draftPayableCents(xml){
  const root=new XMLParser({ignoreAttributes:false,parseTagValue:false}).parse(xml)?.Invoice;
  const node=root?.['cac:LegalMonetaryTotal']?.['cbc:PayableAmount'],text=typeof node==='object'?node?.['#text']:node;
  if(typeof text!=='string'||!/^\d+\.\d{2}$/.test(text))throw Error('Ödenecek tutar doğrulanamadı.');
  const [whole,fraction]=text.split('.'),value=Number(whole)*100+Number(fraction);
  if(!Number.isSafeInteger(value)||value<=0)throw Error('Ödenecek tutar doğrulanamadı.');return value;
}

// Only the narrow, regular one-line case is currently supported. Unsupported
// UBL structures fail closed; in particular a signed source is never submitted.
export function prepareSingleLineDraft(xml, input){
  if(typeof xml!=='string'||xml.length>5_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('Kaynak XML geçersiz.');
  if(!input||!/^\d{4}-\d{2}-\d{2}$/.test(input.issueDate)||new Date(input.issueDate).toISOString().slice(0,10)!==input.issueDate||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.uuid||'')||!Number.isSafeInteger(input.amountCents)||input.amountCents<=0)throw Error('Yeni fatura tarihi, kimliği veya tutarı geçersiz.');
  const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'@_',parseTagValue:false,trimValues:false});
  const obj=parser.parse(xml),root=obj.Invoice;if(!root||Object.keys(obj).filter(x=>x!=='?xml').length!==1)throw Error('Tek bir UBL fatura gerekli.');
  const one=(value)=>value&&!Array.isArray(value)&&typeof value==='object';
  const val=(node)=>typeof node==='object'?node?.['#text']:node;
  const set=(parent,key,value)=>{if(parent[key]===undefined)throw Error('Zorunlu UBL alanı eksik: '+key);if(one(parent[key]))parent[key]['#text']=value;else parent[key]=value;};
  if(String(val(root['cbc:InvoiceTypeCode']))!=='SATIS'||String(val(root['cbc:DocumentCurrencyCode']))!=='TRY'||!one(root['cac:InvoiceLine'])||root['cac:WithholdingTaxTotal']||root['cac:AllowanceCharge'])throw Error('Bu fatura türü henüz desteklenmiyor.');
  const line=root['cac:InvoiceLine'],tax=root['cac:TaxTotal'],lineTax=line['cac:TaxTotal'],mon=root['cac:LegalMonetaryTotal'];
  if(!one(tax)||!one(lineTax)||!one(tax['cac:TaxSubtotal'])||!one(lineTax['cac:TaxSubtotal'])||!one(mon)||!one(line['cac:Price'])||!one(line['cac:Item'])||String(val(line['cbc:InvoicedQuantity'])).trim()!=='1'||line['cac:AllowanceCharge'])throw Error('Fatura yapısı otomatik hazırlamaya uygun değil.');
  const subtotal=tax['cac:TaxSubtotal'],lineSubtotal=lineTax['cac:TaxSubtotal'],rate=Number(val(subtotal['cbc:Percent']));
  if(!Number.isFinite(rate)||rate<0||rate>100||rate!==Number(val(lineSubtotal['cbc:Percent']))||String(val(subtotal['cac:TaxCategory']?.['cac:TaxScheme']?.['cbc:TaxTypeCode']))!=='0015')throw Error('KDV bilgisi doğrulanamadı.');
  for(const k of ['cbc:AllowanceTotalAmount','cbc:ChargeTotalAmount','cbc:PrepaidAmount','cbc:PayableRoundingAmount'])if(mon[k]!==undefined&&Number(val(mon[k]))!==0)throw Error('İndirim veya ek tutar otomatik işlenemez.');
  const amount=n=>(n/100).toFixed(2),net=input.amountCents,vat=Math.round(net*rate/100),gross=net+vat;
  set(root,'cbc:UUID',input.uuid);set(root,'cbc:IssueDate',input.issueDate);set(root,'cbc:ID','');
  if(!one(root['ext:UBLExtensions'])||!one(root['ext:UBLExtensions']['ext:UBLExtension'])||!one(root['ext:UBLExtensions']['ext:UBLExtension']['ext:ExtensionContent']))throw Error('İmza alanı doğrulanamadı.');
  root['ext:UBLExtensions']['ext:UBLExtension']['ext:ExtensionContent']='';delete root['cac:Signature'];
  set(line,'cbc:LineExtensionAmount',amount(net));set(line['cac:Price'],'cbc:PriceAmount',amount(net));
  for(const t of [tax,lineTax]){set(t,'cbc:TaxAmount',amount(vat));set(t['cac:TaxSubtotal'],'cbc:TaxableAmount',amount(net));set(t['cac:TaxSubtotal'],'cbc:TaxAmount',amount(vat));}
  for(const k of ['cbc:LineExtensionAmount','cbc:TaxExclusiveAmount'])set(mon,k,amount(net));
  for(const k of ['cbc:TaxInclusiveAmount','cbc:PayableAmount'])set(mon,k,amount(gross));
  if(typeof val(line['cac:Item']['cbc:Name'])!=='string'||!val(line['cac:Item']['cbc:Name']).trim())throw Error('Kaynak hizmet açıklaması eksik.');
  return new XMLBuilder({ignoreAttributes:false,attributeNamePrefix:'@_',format:false,suppressEmptyNode:false}).build(obj);
}
