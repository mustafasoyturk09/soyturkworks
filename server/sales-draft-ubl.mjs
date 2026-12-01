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

// A changed SS NO may replace only the identified purchase-order reference.
// Other fields (including service notes and party identifiers) stay intact.
function applyExcelSsno(root,input){
  const pattern=/^(\s*#?SS\s*NO\s*:\s*#?)([A-Z0-9][A-Z0-9/-]{0,63})(\s*#?\s*)$/i;
  const order=root['cac:OrderReference'],node=order?.['cbc:ID'];
  const value=typeof node==='object'?node?.['#text']:node;
  const match=typeof value==='string'?value.match(pattern):null;
  const supplied=input.excelSsno||'',previous=input.referenceSsno||'';
  const fields=[];
  function visit(key,entry){
    if(entry==null||['ext:UBLExtensions','cac:Signature','cbc:EmbeddedDocumentBinaryObject'].includes(key))return;
    if(typeof entry==='string'){
      if(/\bSS[ _-]*NO\s*[:#]/i.test(entry))fields.push(entry);
    }else if(typeof entry==='object'){
      if(/^SS[ _-]*NO$/i.test(entry['@_schemeID']||''))fields.push('SSNO:'+entry['#text']);
      for(const [child,v] of Object.entries(entry))visit(child,v);
    }
  }
  visit('Invoice',root);
  if(!fields.length&&!supplied&&!previous)return;
  const ids=fields.flatMap(text=>[...text.matchAll(/\bSS[ _-]*NO\s*[:#]+\s*([A-Z0-9][A-Z0-9/-]{0,63})(?![A-Z0-9/-])/gi)].map(m=>m[1]));
  if(!/^[A-Z0-9][A-Z0-9/-]{0,63}$/i.test(supplied)||!previous||!ids.length||ids.length!==fields.length||ids.some(id=>id!==previous))throw Error('Excel ve kaynak XML SS NO doğrulanamadı.');
  if(supplied===previous)return;
  if(input.ssnoChangeReviewed!==true||!match||match[2]!==previous||fields.length!==1||Array.isArray(order))throw Error('Yeni SS NO için şube ve kaynak sipariş referansı doğrulanmalı.');
  const updated=match[1]+supplied+match[3];
  if(typeof node==='object')node['#text']=updated;else order['cbc:ID']=updated;
}

// Retain source line order and tax schemes. Only homogeneous VAT and a single
// source withholding scheme can be recomputed without additional accounting input.
export function prepareInvoiceDraft(xml, input){
  if(typeof xml!=='string'||xml.length>5_000_000||/<!DOCTYPE|<!ENTITY/i.test(xml)||XMLValidator.validate(xml)!==true)throw Error('Kaynak XML geçersiz.');
  if(!input||!/^\d{4}-\d{2}-\d{2}$/.test(input.issueDate)||new Date(input.issueDate).toISOString().slice(0,10)!==input.issueDate||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.uuid||'')||!Number.isSafeInteger(input.amountCents)||input.amountCents<=0)throw Error('Yeni fatura tarihi, kimliği veya tutarı geçersiz.');
  const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'@_',parseTagValue:false,trimValues:false});
  const obj=parser.parse(xml),root=obj.Invoice;if(!root||Object.keys(obj).filter(x=>x!=='?xml').length!==1)throw Error('Tek bir UBL fatura gerekli.');
  applyExcelSsno(root,input);
  const one=(value)=>value&&!Array.isArray(value)&&typeof value==='object';
  const val=(node)=>typeof node==='object'?node?.['#text']:node;
  const set=(parent,key,value)=>{if(parent[key]===undefined)throw Error('Zorunlu UBL alanı eksik: '+key);if(one(parent[key]))parent[key]['#text']=value;else parent[key]=value;};
  const type=val(root['cbc:InvoiceTypeCode']),profile=val(root['cbc:ProfileID']);
  if((profile&&!['TEMELFATURA','TICARIFATURA'].includes(profile))||!['SATIS','TEVKIFAT'].includes(type)||val(root['cbc:DocumentCurrencyCode'])!=='TRY'||root['cac:AllowanceCharge'])throw Error('Bu fatura türü henüz desteklenmiyor.');
  const sourceLines=root['cac:InvoiceLine'],lines=Array.isArray(sourceLines)?sourceLines:[sourceLines];
  const tax=root['cac:TaxTotal'],mon=root['cac:LegalMonetaryTotal'],withholding=root['cac:WithholdingTaxTotal'];
  const sub=t=>t?.['cac:TaxSubtotal'],code=t=>val(sub(t)?.['cac:TaxCategory']?.['cac:TaxScheme']?.['cbc:TaxTypeCode']);
  const rate=t=>{const value=val(sub(t)?.['cbc:Percent']);return /^\d{1,3}(?:\.0+)?$/.test(value)?Number(value):NaN;};
  const vatRate=rate(tax),withheldRate=rate(withholding);
  if(!one(mon)||!one(tax)||!one(sub(tax))||code(tax)!=='0015'||!(vatRate>=0&&vatRate<=100))throw Error('KDV bilgisi doğrulanamadı.');
  const withheld=type==='TEVKIFAT';
  if(withheld?!(one(withholding)&&one(sub(withholding))&&/^6\d{2}$/.test(code(withholding))&&withheldRate>0&&withheldRate<=100):withholding!==undefined)throw Error('Kaynak tevkifat kodu veya oranı doğrulanamadı.');
  for(const k of ['cbc:AllowanceTotalAmount','cbc:ChargeTotalAmount','cbc:PrepaidAmount','cbc:PayableRoundingAmount'])if(mon[k]!==undefined&&Number(val(mon[k]))!==0)throw Error('İndirim veya ek tutar otomatik işlenemez.');
  const net=input.amountCents,allocation=input.lineAmounts??(lines.length===1?[net]:[]);
  if(!lines.length||!Array.isArray(allocation)||allocation.length!==lines.length||allocation.some(n=>!Number.isSafeInteger(n)||n<=0)||allocation.reduce((sum,n)=>sum+n,0)!==net||!Number.isSafeInteger(net*100))throw Error('Hizmet satırlarının tutarları Excel matrahına eşit olmalı.');
  const originalNet=Number(val(mon['cbc:TaxExclusiveAmount']));
  const notes=[root['cbc:Note']||[]].flat();
  if(Math.round(originalNet*100)!==net&&notes.some(note=>/^\s*#?yaln[ıi]z\b/iu.test(String(val(note)))))throw Error('Kaynak XML notunda eski tutar yazıyla belirtilmiş. Tutar değiştiği için taslak kontrol gerektiriyor.');
  const amount=n=>(n/100).toFixed(2);
  function updateTax(t,base,value){
    set(t,'cbc:TaxAmount',amount(value));set(sub(t),'cbc:TaxableAmount',amount(base));set(sub(t),'cbc:TaxAmount',amount(value));
  }
  let vat=0,retained=0;
  for(const [index,line] of lines.entries()){
    const lineTax=line?.['cac:TaxTotal'],lineWithheld=line?.['cac:WithholdingTaxTotal'];
    if(!one(line)||!one(line['cac:Price'])||!one(line['cac:Item'])||!one(lineTax)||!one(sub(lineTax))||rate(lineTax)!==vatRate||(code(lineTax)&&code(lineTax)!=='0015')||String(val(line['cbc:InvoicedQuantity'])).trim()!=='1'||line['cac:AllowanceCharge'])throw Error('Hizmet satırının miktarı, KDV bilgisi veya indirimi doğrulanamadı.');
    if(typeof val(line['cac:Item']['cbc:Name'])!=='string'||!val(line['cac:Item']['cbc:Name']).trim())throw Error('Kaynak hizmet açıklaması eksik.');
    if(withheld?(!one(lineWithheld)||!one(sub(lineWithheld))||code(lineWithheld)!==code(withholding)||rate(lineWithheld)!==withheldRate):lineWithheld!==undefined)throw Error('Satırın tevkifat bilgileri fatura toplamıyla uyuşmuyor.');
    const base=allocation[index],lineVat=Math.round(base*vatRate/100);
    set(line,'cbc:LineExtensionAmount',amount(base));set(line['cac:Price'],'cbc:PriceAmount',amount(base));updateTax(lineTax,base,lineVat);vat+=lineVat;
    if(withheld){const retention=Math.round(lineVat*withheldRate/100);retained+=retention;updateTax(lineWithheld,lineVat,retention);}
  }
  updateTax(tax,net,vat);if(withheld)updateTax(withholding,vat,retained);
  const gross=net+vat;
  for(const k of ['cbc:LineExtensionAmount','cbc:TaxExclusiveAmount'])set(mon,k,amount(net));
  set(mon,'cbc:TaxInclusiveAmount',amount(gross));set(mon,'cbc:PayableAmount',amount(gross-retained));
  set(root,'cbc:UUID',input.uuid);set(root,'cbc:IssueDate',input.issueDate);set(root,'cbc:ID','');
  if(!one(root['ext:UBLExtensions'])||!one(root['ext:UBLExtensions']['ext:UBLExtension'])||!one(root['ext:UBLExtensions']['ext:UBLExtension']['ext:ExtensionContent']))throw Error('İmza alanı doğrulanamadı.');
  root['ext:UBLExtensions']['ext:UBLExtension']['ext:ExtensionContent']='';delete root['cac:Signature'];
  return new XMLBuilder({ignoreAttributes:false,attributeNamePrefix:'@_',format:false,suppressEmptyNode:false}).build(obj);
}
