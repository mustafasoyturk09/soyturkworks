
/* =====================================================================
   v86 - SATIŞ FATURALARI: Pusula / KİB PDF -> kontrollü Logo SALES_INVOICES.
   İki firmanın çalışma listeleri, rapor geçmişleri ve XML kuralları ayrıdır.
   Yalnızca #page-satis ve s79- önekli öğelerle çalışır.
   ===================================================================== */
(function(){
  'use strict';
  var page = document.getElementById('page-satis');
  if(!page || !document.getElementById('s79Drop')) return;

  var MAX_FILES = 500;
  // A new seller must register its own prefix, accounts and history key. No default seller.
  var SALES_COMPANIES=Object.fromEntries(Object.entries(window.SWWorkspace.names).map(([id,label])=>[id,{label,prefix:id==='PUSULA'?'PUS':id==='KIB'?'KIB':''}]));
  var SALES_BRANCH_RULES={PUSULA:{
      '6200443970':[['NISA HASTANESI','120.01.185'],['ACIBADEM BOLGE','120.01.206'],['MEGA HASTANESI','120.01.050'],['ISTANBUL MEDIPOL HASTANESI','120.01.184']],
      '7060030488':[['ATAPARK','120.01.255'],['KEMALOZ','120.01.061']],
      '6130582094':[['ISTANBUL ONKOLOJI','120.04.022'],['GEBZE FATIH','120.04.021'],['ATASEHIR','120.04.020'],['BAHCELIEVLER','120.04.013'],['TRABZON YILDIZLI','120.04.007'],['TRABZON KARADENIZ','120.04.017'],['PENDIK','120.04.004'],['GOZTEPE','120.04.010'],['BURSA','120.04.016'],['MERSIN','120.04.005'],['ULUS LIV','120.04.014'],['ORDU','120.04.012'],['BATIKENT','120.04.009'],['ANTALYA','120.04.011'],['INCEK','120.04.019'],['FLATOFIS','120.01.052']],
      '7420398563':[['VADI LIV','120.01.146'],['LIV SUBESI','120.01.140'],['MALTEPE','120.01.091'],['ADANA','120.01.181'],['SEYHAN','120.01.182'],['MERKEZ','120.01.134']],
      '4810611692':[['BAHCESEHIR','120.03.002'],['GAZIOSMANPASA','120.03.001'],['ISU DENT','120.03.003'],['TOPKAPI','120.03.004'],['TIP FAKULTESI','120.03.005']],
      '6130721685':[['GEBZE','120.01.099'],['KOCAELI','120.01.133']],
      '6850466349':[['SILIVRI','120.01.207'],['EREGLI','120.01.208'],['AVCILAR','120.01.209']],
      '5280597407':[['CEKMEKOY','120.01.238'],['RUZGARLIBAHCE','120.01.170']]
    },KIB:{}};
  var s153Seed=s153ReadSeed(),s153Storage=s153MakeStorage(s153Seed);
  var s156ExtraCompanies=s156LoadCompanies();
  var s151Undo=s151LoadUndo(),s151MemoryOpen=false,s151MigrationMessage='';
  var s150ServiceKey='fc_sales_service_memory_v1',s150Services=s150LoadServices(),s150Dirty=false;
  var s102Busy=false,s102LastMatch={},s102MemoryKey='fc_sales_branch_memory_v1';
  var s102Memory=s102LoadMemory();
  var activeCompany = window.SWWorkspace.companyId;
  // Eski firma eşleştirmeleri yeni satış kurallarına taşınmaz. Çalışma listesi ve geçmiş korunur.
  if(activeCompany!=='PUSULA'&&s153Storage.getItem('fc_sales_nonpusula_rules_reset_v1')!=='1'){
    s102Memory=[];
    s150Services=[];
    delete s151Undo[activeCompany];
    try{
      s153Storage.setItem(s102MemoryKey,'[]');
      s153Storage.setItem(s150ServiceKey,'[]');
      s153Storage.setItem('fc_sales_memory_undo_v1',JSON.stringify(s151Undo));
      s153Storage.setItem('fc_sales_nonpusula_rules_reset_v1','1');
    }catch(e){}
  }
  var HISTORY_KEYS = Object.fromEntries(Object.keys(SALES_COMPANIES).map(c=>[c,c==='PUSULA'?'fc_sales_history_v1':c==='KIB'?'fc_sales_history_kib_v1':'fc_sales_history_'+c.toLowerCase()+'_v1']));
  function emptyState(company){return{company:company,records:[],filter:'all',issueFilter:'',search:'',history:loadHistory(company),fileUrls:{},pendingExport:[],historyOpen:false,reportMode:'single'};}
  Object.keys(s156ExtraCompanies).forEach(function(c){HISTORY_KEYS[c]='fc_sales_history_'+c.toLowerCase()+'_v1';});
  var companyStates={};Object.keys(SALES_COMPANIES).forEach(function(c){companyStates[c]=emptyState(c);});
  var state = companyStates[activeCompany];
  /* Temmuz 2026 Logo dışa aktarımı ile doğrulanan tekil VKN -> cari kodları.
     Aynı VKN'de birden fazla şube kodu olan firmalar bu tabloda bilinçli olarak yoktur. */
  var CUSTOMER_BY_VKN = {
    '0012637028':'120.01.197','0080783717':'120.01.003','0081950962':'120.01.250','0100467727':'120.01.191','0250878733':'120.01.194','0680061327':'120.01.243','0680578123':'120.01.126','0690158528':'120.01.046','0700086545':'120.01.149','0700675761':'120.01.180','0850347484':'120.01.106','0900668135':'120.01.193','1050602704':'120.01.007','1271180696':'120.01.220','1550565770':'120.01.221','1710019769':'120.01.254','1780748276':'120.01.069','1910572062':'120.01.173','1910572175':'120.01.172','2090063434':'120.01.161','2710839371':'120.01.154','2720805474':'120.01.155','2940338626':'120.01.022','2990076074':'120.01.114','3292178406':'120.01.223','3340187736':'120.01.025','3360066741':'120.01.188','3540351012':'120.01.204','3770885673':'120.01.228','3800537069':'120.01.028','3880693450':'120.01.178','3881273840':'120.01.179','4220964054':'120.01.192','4510016851':'120.01.131','4630245293':'120.01.257','4810037012':'120.01.145','4810101280':'120.01.070','4810552613':'120.01.037','4810975206':'120.01.239','5280597407':'120.01.170','5440012219':'120.01.101','5601097560':'120.01.166','5640545072':'120.01.045','6080063965':'120.01.218','6080457900':'120.01.253','6110524223':'120.01.235','6130702624':'120.01.048','6130718916':'120.01.108','6130759810':'120.01.051','6190544752':'120.01.086','6221732027':'120.01.137','6222248171':'120.01.165','6222502550':'120.01.213','6230322595':'120.01.089','6291331157':'120.01.256','6300435303':'120.01.132','6300714041':'120.01.189','6310103199':'120.01.054','6581128668':'120.01.203','6850048173':'120.01.222','6850064236':'120.01.059','6850439355':'120.01.058','6850452258':'120.01.159','6850457662':'120.01.060','6850522139':'120.01.199','7440066456':'120.01.241','7450380053':'120.01.162','7610089282':'120.01.110','7640051114':'120.01.224','7750434067':'120.01.130','7890017136':'120.01.251','8010654664':'120.01.068','8170192551':'120.01.071','8370071590':'120.01.128','8720075424':'120.01.093','8940046700':'120.01.075'
  };
  var CONFLICT_VKNS = {'6200443970':1,'7060030488':1,'6130582094':1,'7420398563':1,'4810611692':1,'6130721685':1,'6850466349':1};
  var KNOWN_DOC_ARP = {
    'PUS2026000001074':'120.01.184','PUS2026000001075':'120.01.185','PUS2026000001076':'120.01.050','PUS2026000001077':'120.01.206','PUS2026000001087':'120.01.061','PUS2026000001088':'120.01.255','PUS2026000001098':'120.01.052','PUS2026000001099':'120.01.052','PUS2026000001100':'120.01.052','PUS2026000001101':'120.04.004','PUS2026000001102':'120.04.013','PUS2026000001103':'120.04.010','PUS2026000001104':'120.04.016','PUS2026000001105':'120.04.005','PUS2026000001106':'120.04.014','PUS2026000001107':'120.04.012','PUS2026000001108':'120.04.007','PUS2026000001109':'120.04.017','PUS2026000001110':'120.04.009','PUS2026000001111':'120.04.011','PUS2026000001112':'120.04.019','PUS2026000001113':'120.04.021','PUS2026000001114':'120.04.020','PUS2026000001115':'120.04.022','PUS2026000001119':'120.01.091','PUS2026000001120':'120.01.146','PUS2026000001121':'120.01.134','PUS2026000001122':'120.01.140','PUS2026000001123':'120.01.181','PUS2026000001124':'120.01.182','PUS2026000001126':'120.03.002','PUS2026000001127':'120.03.001','PUS2026000001128':'120.03.003','PUS2026000001129':'120.03.004','PUS2026000001130':'120.03.005','PUS2026000001131':'120.01.099','PUS2026000001132':'120.01.133','PUS2026000001175':'120.01.207','PUS2026000001176':'120.01.208','PUS2026000001177':'120.01.209'
  };
  var KNOWN_LINE_DESCRIPTION = {
    'PUS2026000001079':'SUAM DİŞ','PUS2026000001080':'SEFAKÖY','PUS2026000001081':'SUAM ESENLER','PUS2026000001082':'SUAM ÇAMLICA','PUS2026000001083':'PENDİK','PUS2026000001098':'LABORATUAR YAZILIMI COMED LIS','PUS2026000001099':'MERKEZ BAKIM','PUS2026000001100':'MP TEM ŞUBESİ','PUS2026000001136':'KAYSERİ','PUS2026000001137':'KAYSERİ TÜP BEBEK MERKEZİ','PUS2026000001138':'DİCLE HASTANESİ','PUS2026000001139':'DİYARBAKIR HASTANESİ','PUS2026000001140':'MERKEZ','PUS2026000001141':'ANTALYA HASTANESİ','PUS2026000001142':'ANKARA HASTANESİ','PUS2026000001143':'ATAŞEHİR HASTANESİ','PUS2026000001144':'BAHÇELİEVLER HASTANESİ','PUS2026000001145':'ŞİŞLİ HASTANESİ','PUS2026000001146':'MEDROYALTIP MERKEZİ','PUS2026000001147':'EVDE BAKIM TIP MERKEZİ','PUS2026000001148':'KIBRIS TIP MERKEZİ','PUS2026000001149':'BODRUM HASTANESİ','PUS2026000001150':'GÖZTEPE HASTANESİ','PUS2026000001181':'Entegrasyon Geliştirme/Bakım Bedeli'
  };
  var SERVICE_DEFS = {
    'P01.09':'HBYS PACS Kiralama Hizmeti','P01.12':'Pusula HBYS Bakım Hizmeti','P01.13':'Pusula HBYS Ek Yazılım Geliştirme','P01.14':'Pusula HBYS Kiralama Hizmeti','P01.17':'Pusula HBYS Bakım Hizmeti Tevkifatlı','P01.23':'Mobil Hasta Uygulaması','P01.32':'ELIS Aylık Kira Bedeli','P01.34':'Pusula HBYS Kiralama Hizmeti (Tevkifatlı)','P02.14':'CoMed LIS Kiralama Hizmeti','P04.01':'İş Ortakları Komisyon Gelirleri','P06.02':'White Label Mobil Uygulama Bakım-Destek','P09.01':'Allianz Sigorta Ent./Bakım/Destek Hiz.Bedeli'
  };
  /* Logo dışa aktarımlarında doğrulanan Pusula cari kartı -> muhasebe hesabı istisnaları. */
  var SALES_GL_BY_ARP = {
    PUSULA: {
      '120.01.208':'120.01.207','120.01.209':'120.01.207'
    }
  };
  function salesGlCode(company,arpCode){
    var map=SALES_GL_BY_ARP[company]||{};
    return map[arpCode]||arpCode;
  }
  var SERVICE_RULES = [
    {test:/PACS\s+KİRA\s+BEDELİ/i,code:'P01.09'},
    {test:/MOBİL\s+UYGULAMA\s+BAKIM\s+BEDELİ/i,code:'P01.23'},
    {test:/LABORATUAR\s+YAZILIMI\s*-?\s*COMED\s+LIS/i,code:'P02.14'},
    {test:/ELİS\s+AYLIK\s+KİRA\s+BEDELİ/i,code:'P01.32'},
    {test:/ENTEGRASYON\s+GELİŞTİRME\s*\/\s*BAKIM\s+BEDELİ/i,code:'P04.01'},
    {test:/ALLIANZ\s+SİGORTA\s+ENTEGRASYON\s*\/\s*BAKIM\s*\/\s*DESTEK\s+HİZMETLERİ\s+BEDELİ/i,code:'P09.01'},
    {test:/AYLIK\s+BAKIM\s*-\s*GÜNCELLEME\s+BEDELİ/i,code:'P06.02'},
    {test:/EK\s+GELİŞTİRME\s+BEDELİ/i,code:'P01.13'},
    {test:/HBYS\s+LİSANS\s+KİRALAMA\s+KDV\s+TEVKİFAT\s+BEDELİ/i,code:'P01.34'},
    {test:/(?:HBYS\s+)?(?:LİSANS\s+)?KİRA(?:LAMA)?\s+BEDELİ/i,code:'P01.14'},
    {test:/(?:HBYS\s+HİZMET|HBYS\s+BAKIM|MERKEZ\s+BAKIM|MERKEZ\s+HBYS\s+BAKIM|HASTANE\s+BİLGİ\s+YÖNETİM\s+SİSTEMİ\s+BAKIM)\s+BEDELİ/i,code:'P01.12'}
  ];
  var ISO_MAP = {0x011E:0xD0,0x0130:0xDD,0x015E:0xDE,0x011F:0xF0,0x0131:0xFD,0x015F:0xFE};

  function loadHistory(company){ if(!s151CompanyKnown(company)||!HISTORY_KEYS[company])return [];try{return JSON.parse(s153Storage.getItem(HISTORY_KEYS[company])||'[]')||[];}catch(e){return [];} }
  function saveHistory(){ if(!s151CompanyKnown(activeCompany)||state.company!==activeCompany)throw new Error('Firma bağlamı geçersiz.');try{s153Storage.setItem(HISTORY_KEYS[activeCompany],JSON.stringify(state.history));}catch(e){showNotice('Aylık geçmiş kaydedilemedi: tarayıcı depolama alanı dolu olabilir.');} }
  function uid(){ return 's79-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8); }
  function xmlEsc(s){ return String(s==null?'':s).normalize('NFC').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;'); }
  function htmlEsc(s){ var d=document.createElement('div'); d.textContent=String(s==null?'':s); return d.innerHTML.replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
  function uuid(){ if(window.crypto&&crypto.randomUUID)return crypto.randomUUID().toUpperCase(); var h='0123456789ABCDEF',p=function(n){var s='';while(n--)s+=h[Math.floor(Math.random()*16)];return s;};return p(8)+'-'+p(4)+'-'+p(4)+'-'+p(4)+'-'+p(12); }
  function money(n){ return (Number(n)||0).toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
  function unitAmount(n){return Number(n).toLocaleString('tr-TR',{maximumFractionDigits:6});}
  function num(raw){
    var s=String(raw==null?'':raw).replace(/\s|TL|TRY|₺/gi,'').trim(); if(!s)return 0;
    var c=s.lastIndexOf(','),d=s.lastIndexOf('.');
    if(c>=0&&d>=0) s=c>d?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'');
    else if(c>=0) s=s.replace(/\./g,'').replace(',','.');
    else if(/^[-+]?\d{1,3}(?:\.\d{3})+$/.test(s)) s=s.replace(/\./g,'');
    else if((s.match(/\./g)||[]).length>1) s=s.replace(/\./g,'');
    var n=parseFloat(s); return isFinite(n)?n:0;
  }
  function trDate(raw){ var m=String(raw||'').match(/(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})/); return m?m[1].padStart(2,'0')+'.'+m[2].padStart(2,'0')+'.'+m[3]:''; }
  function isoDate(tr){ var p=String(tr||'').split('.'); return p.length===3?p[2]+'-'+p[1]+'-'+p[0]:''; }
  function addDays(tr,days){ var p=String(tr||'').split('.'); if(p.length!==3)return tr; var d=new Date(+p[2],+p[1]-1,+p[0]);d.setDate(d.getDate()+days);return String(d.getDate()).padStart(2,'0')+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+d.getFullYear(); }
  function showNotice(msg){ var n=document.getElementById('s79Notice'); n.textContent=msg||''; n.classList.toggle('show',!!msg); }

  function groupedLines(items){
    var groups=[];
    items.forEach(function(it){
      var y=Math.round((it.transform&&it.transform[5])||0),g=groups.find(function(x){return Math.abs(x.y-y)<=2;});
      if(!g){g={y:y,items:[]};groups.push(g);} g.items.push(it);
    });
    return groups.sort(function(a,b){return b.y-a.y;}).map(function(g){return g.items.sort(function(a,b){return a.transform[4]-b.transform[4];}).map(function(x){return x.str;}).join(' ').replace(/\s+/g,' ').trim();}).filter(Boolean);
  }
  function norm(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'I').toUpperCase().replace(/\s+/g,' ').trim();}
  function serviceForDescription(desc){
    if(!s151CompanyKnown(activeCompany))return null;
    var n=norm(desc);
    if(activeCompany!=='PUSULA')return null;
    /* Logo örneklerinde bu ifade hem P01.12 hem P01.14 ile işlendiği için
       otomatik seçim yapılmaz; kullanıcı kontrolü zorunludur. */
    if(/HBYS LISANS BAKIM BEDELI/.test(n))return null;
    var rule=SERVICE_RULES.find(function(x){return x.test.test(String(desc||'').normalize('NFC'));});
    if(!rule)rule=SERVICE_RULES.find(function(x){
      if(x.code==='P01.14'&&!/^(?:HBYS\s+)?(?:LISANS\s+)?KIRA(?:LAMA)?\s+BEDELI(?:\s|$)/.test(n))return false;
      var pattern=x.test.source.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i');
      return new RegExp(pattern,'i').test(n);
    });
    return rule?{code:rule.code,def:SERVICE_DEFS[rule.code]||''}:null;
  }
  function serviceMatches(code,desc){
    if(!s151CompanyKnown(activeCompany))return false;
    if(!code||!String(desc||'').trim())return false;
    var n=norm(desc),c=String(code).trim().toUpperCase();
    if(activeCompany!=='PUSULA')return false;
    if(/HBYS LISANS BAKIM BEDELI/.test(n))return c==='P01.12'||c==='P01.14';
    var r=serviceForDescription(desc);return !!r&&r.code===c;
  }
  function resolveArp(vkn,unvan,flat,docNo){
    var match=s151Lookup(activeCompany,vkn,unvan,flat);s102LastMatch=Object.assign({},match);
    if(!s151CompanyKnown(activeCompany))return '';
    var docs=s156Docs(activeCompany);
    return match.code||(!match.branch?docs[docNo]||'':'');
  }
  function inferLineDescription(unvan){
    var u=String(unvan||'').normalize('NFC').toLocaleUpperCase('tr');
    if(u.indexOf('SUAM DİŞ')>=0||u.indexOf('DİŞ HASTANESİ')>=0)return 'SUAM DİŞ';
    if(u.indexOf('SEFAKÖY')>=0)return 'SEFAKÖY';
    var dash=String(unvan||'').lastIndexOf('-'); return dash>=0?String(unvan).slice(dash+1).trim():'';
  }
  function parseLines(lines,flat){
    var out=[];
    lines.forEach(function(line){
      var m=line.match(/^\s*(\d+)\s+(.+?)\s+([\d.,]+)\s+(Adet|ADET|Saat|Ay|Gün)\s+([\d.,]+)\s*(?:TL|TRY|₺)\s+%?([\d.,]+)/i);
      if(!m)return;
      var desc=m[2].trim(),rule=serviceForDescription(desc);
      out.push({sourceDescription:desc,quantity:num(m[3]),unit:String(m[4]).toLocaleUpperCase('tr'),price:num(m[5]),vat:num(m[6]),code:rule?rule.code:'',masterDef:rule?rule.def:'',lineDescription:''});
    });
    if(!out.length){
      var tableText=flat;
      if(activeCompany==='PUSULA'){
        var start=tableText.search(/Malzeme\s*\/\s*Hizmet\s+Açıklaması/i);
        if(start>=0)tableText=tableText.slice(start);
      }
      var m=tableText.match(/(?:^|\s)1\s+(.+?)\s+([\d.,]+)\s+Adet\s+([\d.,]+)\s*(?:TL|TRY|₺)\s+%?([\d.,]+)/i);
      if(m){var rule=serviceForDescription(m[1]);out.push({sourceDescription:m[1].trim(),quantity:num(m[2]),unit:'ADET',price:num(m[3]),vat:num(m[4]),code:rule?rule.code:'',masterDef:rule?rule.def:'',lineDescription:''});}
    }
    if(!out.length){
      var fm=String(flat||'').match(/(KİB\s+Uygulama\s+Komisyon\s+Bedeli|Kendine\s+İyi\s+Bak\s+Mobil\s+Uygulama\s+Hizmet\s+Bedeli|HBYS\s+LİSANS\s+KİRALAMA\s+KDV\s+TEVKİFAT\s+BEDELİ|HBYS\s+LİSANS\s+KİRALAMA\s+BEDELİ(?:\s*-\s*[A-ZÇĞİÖŞÜ ]+)?|HBYS\s+LİSANS\s+KİRA\s+BEDELİ(?:\s*-\s*[A-ZÇĞİÖŞÜ ]+)?|Hastane\s+Bilgi\s+Yönetim\s+Sistemi\s+Bakım\s+Bedeli|HBYS\s+BAKIM\s+BEDELİ|HBYS\s+HİZMET\s+BEDELİ|PACS\s+KİRA\s+BEDELİ|MOBİL\s+UYGULAMA\s+BAKIM\s+BEDELİ|LABORATUAR\s+YAZILIMI\s*-\s*COMED\s+LIS|Entegrasyon\s+Geliştirme\/Bakım\s+Bedeli|Allianz\s+Sigorta\s+Entegrasyon\/Bakım\/Destek\s+Hizmetleri\s+Bedeli|Aylık\s+Bakım\s*-\s*Güncelleme\s+Bedeli|EK\s+GELİŞTİRME\s+BEDELİ)[\s\S]{0,180}?(\d+[.,]?\d*)\s+Adet\s+([\d.,]+)\s*(?:TL|TRY|₺)[\s\S]{0,80}?%?([\d.,]+)/i);
      if(fm){var fr=serviceForDescription(fm[1]);out.push({sourceDescription:fm[1].replace(/\s+/g,' ').trim(),quantity:num(fm[2]),unit:'ADET',price:num(fm[3]),vat:num(fm[4]),code:fr?fr.code:'',masterDef:fr?fr.def:'',lineDescription:''});}
    }
    return out;
  }
  async function readPdf(file){
    var rec={company:activeCompany,id:uid(),file:file,fileName:file.name,status:'reading',warnings:[],date:'',docNo:'',unvan:'',vkn:'',arpCode:'',lines:[],sourceNet:0,open:false,linesOpen:false};
    state.records.push(rec); render();
    try{
      if(typeof pdfjsLib==='undefined')throw new Error('PDF.js yüklenemedi. İnternet bağlantısını kontrol edip sayfayı yenileyin.');
      var buffer=await file.arrayBuffer(),pdf=await pdfjsLib.getDocument({isEvalSupported:false,data:buffer.slice(0)}).promise,textParts=[],lines=[],s149Recipient=null;
      for(var p=1;p<=Math.min(pdf.numPages,3);p++){var pg=await pdf.getPage(p),ct=await pg.getTextContent();textParts.push(ct.items.map(function(x){return x.str;}).join(' '));lines=lines.concat(groupedLines(ct.items));if(p===1)s149Recipient=s149ReadRecipient(ct.items);}
      var flat=textParts.join(' ').replace(/\s+/g,' '),vkns=[];
      lines.filter(function(line){return /\bVKN\b/i.test(line);}).forEach(function(line){var m=line.match(/\b(\d{10})\b/);if(m)vkns.push(m[1]);});
      rec.vkn=vkns.length?vkns[vkns.length-1]:'';
      var nm=flat.match(/Fatura\s*No\s*:\s*([A-Z0-9-]{8,})/i); rec.docNo=nm?nm[1]:((file.name.match(/(?:PUS|KIB)\d{13}/i)||[])[0]||'');
      var dm=flat.match(/Fatura\s*Tarihi\s*:\s*(\d{1,2}[.\/-]\d{1,2}[.\/-]\d{4})/i); rec.date=dm?trDate(dm[1]):'';
      var fileTitle=file.name.replace(/\.pdf$/i,'').replace(/^(?:PUS|KIB)\d{13}\s*-\s*/i,'').trim().normalize('NFC');
      var um=flat.match(/SAYIN\s+(.+?)\s+Özelleştirme\s*No/i); rec.unvan=fileTitle||(um?um[1].replace(/\s+/g,' ').trim():'');
      rec.s150OriginalTitle=rec.unvan;rec.sourceRecipient=s102Recipient(lines);rec.sourceFileTitle=fileTitle;rec.sourceFlat=flat;rec.sourceVkn=rec.vkn;
      if(s149Recipient){
        rec.s149LegacyIdentity=s102Identity(rec);
        rec.s149PdfTitle=s149Recipient.title;rec.s149PdfRecipient=s149Recipient.text;
        rec.s149PdfVkn=s149Recipient.vkn;
        rec.unvan=s149Recipient.title;rec.vkn=s149Recipient.vkn;
        rec.sourceRecipient=s149Recipient.text;rec.sourceVkn=rec.vkn;
      }
      rec.s149Withholding=activeCompany==='PUSULA'&&/Fatura\s*Tipi\s*:\s*TEVK[Iİ]FAT/i.test(flat);
      rec.arpCode=resolveArp(rec.vkn,rec.unvan,flat,rec.docNo);rec.s102Match=Object.assign({},s102LastMatch);s102Restore(rec);
      rec.lines=parseLines(lines,flat);
      var totalMatches=[],tm,tr=/Ödenecek\s+Tutar\s+([\d.,]+)\s*(?:TL|TRY|₺)/gi; while((tm=tr.exec(flat)))totalMatches.push(num(tm[1])); rec.sourceNet=totalMatches.length?totalMatches[totalMatches.length-1]:0;
      s154PrepareDescriptions(rec);
      rec.status='review'; evaluate(rec);
      state.fileUrls[rec.id]=URL.createObjectURL(file);
    }catch(err){rec.status='error';rec.error=err&&err.message?err.message:String(err);}
    render();
  }

  function s178Child(node,name){return node&&Array.from(node.children||[]).find(function(x){return x.localName===name;})||null;}
  function s178Text(node){for(var i=1;i<arguments.length;i++)node=s178Child(node,arguments[i]);return node?String(node.textContent||'').trim():'';}
  function s178Children(node,name){return Array.from(node&&node.children||[]).filter(function(x){return x.localName===name;});}
  function s178Amount(value){var text=String(value||'').trim();return /^\d+(?:\.\d{1,6})?$/.test(text)?Number(text):NaN;}
  function s178ParseXml(source,fileName){
    if(source.length>8*1024*1024)throw new Error('XML 8 MB sınırını aşıyor.');
    if(/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source))throw new Error('XML içinde dış varlık veya belge türü tanımı desteklenmiyor.');
    var doc=new DOMParser().parseFromString(source,'application/xml'),root=doc.documentElement;
    if(doc.querySelector('parsererror')||!root||root.localName!=='Invoice'||root.namespaceURI!=='urn:oasis:names:specification:ubl:schema:xsd:Invoice-2')throw new Error('Geçerli bir İzibiz UBL satış faturası XML’i seçin.');
    var buyer=s178Child(s178Child(root,'AccountingCustomerParty'),'Party'),identifiers=s178Children(buyer,'PartyIdentification').map(function(x){return s178Text(x,'ID');});
    var vkn=identifiers.find(function(x){return /^\d{10}$/.test(x);})||identifiers.find(function(x){return /^\d{11}$/.test(x);})||'';
    var title=s178Text(buyer,'PartyName','Name'),addressNode=s178Child(buyer,'PostalAddress');
    var address=['StreetName','BuildingNumber','CitySubdivisionName','CityName'].map(function(x){return s178Text(addressNode,x);}).filter(Boolean).join(' ').replace(/\s+/g,' ').trim();
    var docNo=s178Text(root,'ID'),dateIso=s178Text(root,'IssueDate'),type=s178Text(root,'InvoiceTypeCode'),currency=s178Text(root,'DocumentCurrencyCode');
    var legal=s178Child(root,'LegalMonetaryTotal'),sourceNet=s178Amount(s178Text(legal,'PayableAmount')),sourceBase=s178Amount(s178Text(legal,'LineExtensionAmount'));
    var sourceVat=s178Amount(s178Text(s178Child(root,'TaxTotal'),'TaxAmount')),warnings=[];
    if(currency!=='TRY')warnings.push('XML para birimi TRY değil; tutarları kontrol edin.');
    if(type!=='SATIS'&&type!=='TEVKIFAT')warnings.push('XML fatura tipi desteklenmiyor: '+type);
    if(!Number.isFinite(sourceNet)||!Number.isFinite(sourceBase)||!Number.isFinite(sourceVat))warnings.push('XML toplamları eksik veya geçersiz.');
    if(s178Children(root,'AllowanceCharge').length||Math.abs(s178Amount(s178Text(legal,'AllowanceTotalAmount'))||0)>.001||Math.abs(s178Amount(s178Text(legal,'ChargeTotalAmount'))||0)>.001)warnings.push('İskonto veya ek ücret var; Logo satırlarını elle kontrol edin.');
    var lines=s178Children(root,'InvoiceLine').map(function(x,index){
      var description=s178Text(x,'Item','Name'),quantity=s178Amount(s178Text(x,'InvoicedQuantity')),price=s178Amount(s178Text(x,'Price','PriceAmount'));
      var base=s178Amount(s178Text(x,'LineExtensionAmount')),vat=s178Amount(s178Text(s178Child(x,'TaxTotal'),'TaxSubtotal','Percent'));
      var withholding=s178Amount(s178Text(s178Child(x,'WithholdingTaxTotal'),'TaxSubtotal','Percent'));
      if(!Number.isFinite(withholding))withholding=0;
      if(!description||!Number.isFinite(quantity)||!Number.isFinite(price)||!Number.isFinite(base)||!Number.isFinite(vat)||vat<0||vat>100||withholding<0||withholding>100)warnings.push((index+1)+'. XML hizmet satırında eksik veya geçersiz alan var.');
      else if(Math.abs(quantity*price-base)>.02)warnings.push((index+1)+'. XML miktar × fiyat ile satır matrahı uyuşmuyor.');
      var rule=serviceForDescription(description),code=rule?rule.code:'',unit=s178Child(x,'InvoicedQuantity')?.getAttribute('unitCode')==='C62'?'ADET':s178Child(x,'InvoicedQuantity')?.getAttribute('unitCode')||'ADET';
      if(activeCompany==='PUSULA'&&/HBYS\s+L[İI]SANS\s+BAKIM\s+BEDEL[İI]/i.test(description)){
        if(vkn==='2710839371')code='P01.14';
        else if(vkn==='2720805474')code='P01.12';
      }
      if(type==='TEVKIFAT'&&activeCompany==='PUSULA'){
        if(/HBYS BAKIM BEDEL[Iİ]/i.test(description))code='P01.17';
        else if(/HBYS L[Iİ]SANS K[Iİ]RALAMA BEDEL[Iİ]/i.test(description))code='P01.34';
      }
      return {sourceDescription:description,quantity:quantity,price:price,vat:vat,withholdingRate:withholding,unit:unit,code:code,masterDef:s156Defs(activeCompany)[code]||'',glCode:withholding?'600.03.001':'',lineDescription:'',sourceBase:base};
    });
    if(!lines.length)warnings.push('XML içinde hizmet satırı bulunamadı.');
    var rec={company:activeCompany,id:uid(),fileName:fileName,sourceKind:'xml',sourceUuid:s178Text(root,'UUID'),sourceDocNo:docNo,status:'review',warnings:[],sourceWarnings:warnings,date:/^\d{4}-\d{2}-\d{2}$/.test(dateIso)?dateIso.slice(8,10)+'.'+dateIso.slice(5,7)+'.'+dateIso.slice(0,4):'',docNo:docNo,unvan:title,vkn:vkn,arpCode:'',lines:lines,sourceNet:sourceNet,sourceBase:sourceBase,sourceVat:sourceVat,sourceXmlTitle:title,sourceAddress:address,sourceRecipient:[title,address].filter(Boolean).join(' · '),sourceVkn:vkn,open:false,linesOpen:false,s149Withholding:type==='TEVKIFAT'};
    rec.arpCode=resolveArp(vkn,title,address,docNo);rec.s102Match=Object.assign({},s102LastMatch);s102Restore(rec);s154PrepareDescriptions(rec);
    return rec;
  }
  async function s178ReadXml(bytes,fileName){
    if(bytes.byteLength>8*1024*1024)throw new Error('XML 8 MB sınırını aşıyor.');
    var source=new TextDecoder('utf-8',{fatal:true}).decode(bytes),rec=s178ParseXml(source,fileName);
    if(state.records.some(function(x){return x.docNo===rec.docNo&&x.sourceUuid&&x.sourceUuid===rec.sourceUuid;}))return false;
    state.records.push(rec);state.fileUrls[rec.id]=URL.createObjectURL(new Blob([bytes],{type:'application/xml;charset=utf-8'}));evaluate(rec);return true;
  }

  function s177University(r){return activeCompany==='PUSULA'&&['4810552613','6200443970','4810037012'].includes(String(r.vkn||''));}
  function s177Branch(value){
    var names=['SUAM DİŞ','SEFAKÖY','SUAM ESENLER','SUAM ÇAMLICA','PENDİK'],text=' '+norm(value||'').replace(/[^A-Z0-9 ]/g,' ').replace(/\s+/g,' ')+' ';
    var found=names.filter(function(name){return text.indexOf(' '+norm(name)+' ')>=0;});
    if(!found.length&&text.indexOf(' DIS HASTANESI ')>=0)found=['SUAM DİŞ'];
    return found.length===1?found[0]:'';
  }
  function s177Description(r,l){
    var current=String(l.lineDescription||'').trim();if(current||l.s150Edited||l.s180MemoryApplied)return current;
    if(activeCompany!=='PUSULA')return '';
    var description=String(l.pdfDescription||l.sourceDescription||'').trim(),title=r.sourceXmlTitle||r.s149PdfTitle||r.unvan||'';
    if(String(r.vkn)==='4810552613'){
      var recipient=[title,r.s149PdfRecipient,r.sourceRecipient,r.sourceFileTitle].filter(Boolean).join(' '),branch=s177Branch(recipient);
      return branch||s177Branch(description)||s177Branch(KNOWN_LINE_DESCRIPTION[r.docNo]||'');
    }
    if(String(r.vkn)==='6200443970'){var name=title.split(/\s+[-–]\s+/).pop().trim();return name===title?'':name.replace(/^ÖZEL\s+/i,'');}
    if(String(r.vkn)==='4810037012'){
      if(/^MERKEZ\s+HBYS/i.test(description))return 'MERKEZ';
      var suffix=description.split(/\s+[-–]\s+/).pop().trim();if(suffix===description)return '';
      return suffix.replace(/^MEMORİAL\s+/i,'').replace(/^MEDROYAL\s+TIP/i,'MEDROYALTIP');
    }
    if(String(r.vkn)==='6130582094'&&!/\s+[-–]\s+/.test(title)){
      if(/MERKEZ\s+BAKIM/i.test(description))return 'MERKEZ BAKIM BEDELİ';
      if(/LABORATUAR\s+YAZILIMI/i.test(description))return 'LABORATUAR YAZILIMI COMED LIS';
      if(/HBYS\s+LİSANS\s+KİRALAMA/i.test(description))return 'MP TEM ŞUBESİ';
    }
    if(String(r.vkn)==='3292178406'&&/Entegrasyon Geliştirme\/Bakım Bedeli/i.test(description))return 'Entegrasyon Geliştirme/Bakım Bedeli';
    return '';
  }
  function s154PrepareDescriptions(rec){
    rec.lines.forEach(function(l){
      l.pdfDescription=l.sourceDescription;
      s150ApplyService(rec,l);
      l.lineDescription=s177Description(rec,l);
    });
  }

  function evaluate(rec){
    if(rec.status==='error'||rec.status==='reading')return rec.status;
    if(!s151CompanyKnown(activeCompany)||state.company!==activeCompany||rec.company&&rec.company!==activeCompany){rec.warnings=['FİRMA ÇELİŞKİSİ: Bu kayıt seçili firmaya ait değil.'];rec.status='review';return rec.status;}
    if(!rec.s102NeedsConfirmation&&rec.s102Confirmed!==s102Signature(rec))s102Restore(rec);
    rec.lines.forEach(function(l){if(!l.s156Editing)l.lineDescription=s177Description(rec,l);});
    var w=s102Warnings(rec).concat(rec.sourceWarnings||[]);if(activeCompany!=='PUSULA')w.push('Bu firma için satış faturası Logo kuralları henüz tanımlanmadı.');if(s156HasDraft(rec))w.push('Kaydedilmemiş satır veya cari değişikliği var.');
    if(!/^\d{2}\.\d{2}\.\d{4}$/.test(rec.date))w.push('Fatura tarihi okunamadı veya geçersiz.');
    if(!rec.docNo)w.push('Belge numarası okunamadı.');
    else if(activeCompany==='KIB'&&!/^KIB/i.test(rec.docNo))w.push('Bu belge Kendine İyi Bak faturası değil; KİB tarafında XML\'e alınamaz.');
    else if(activeCompany==='PUSULA'&&!/^PUS/i.test(rec.docNo))w.push('Bu belge Pusula faturası değil; Pusula tarafında XML\'e alınamaz.');
    if(!rec.unvan)w.push('Cari unvan okunamadı.');
    if(!rec.vkn)w.push('Alıcı VKN okunamadı.');
    if(!rec.arpCode)w.push('Cari hesap kodu tanınmadı; elle girin.');
    if(!rec.lines.length)w.push('Fatura hizmet satırı okunamadı.');
    rec.lines.forEach(function(l,i){
      if(!String(l.sourceDescription||'').trim())w.push((i+1)+'. satırın XML hizmet açıklaması okunamadı.');
      if(!l.code)w.push((i+1)+'. satırın hizmet kodu tanınmadı.');
      var serviceWarning=s150ServiceWarning(rec,l);if(serviceWarning)w.push((i+1)+'. satır: '+serviceWarning);
      if(!s150Gl(l))w.push((i+1)+'. satırın hizmet muhasebe hesabını girin.');
      if(!(l.quantity>0))w.push((i+1)+'. satırın adedi geçersiz.');if(!(l.price>0))w.push((i+1)+'. satırın birim fiyatı geçersiz.');if(!(l.vat>=0))w.push((i+1)+'. satırın KDV oranı geçersiz.');
      if(s177University(rec)&&!s177Description(rec,l)&&!s180VerifiedEmptyDescription(rec,l))w.push((i+1)+'. satır için şube adı Logo açıklamasına yazılmalı.');
    });
    var dup=state.records.filter(function(x){return x!==rec&&x.docNo&&x.docNo===rec.docNo;}).length||state.history.some(function(x){return x.docNo&&x.docNo===rec.docNo;});
    if(dup)w.push('Belge No mükerrer: '+rec.docNo+' çalışma listesinde veya geçmişte birden fazla bulunuyor. İki kaydın da Belge No alanını kontrol edin.');
    var calculated=totals(rec);if(Number.isFinite(rec.sourceNet)&&Math.abs(calculated.net-rec.sourceNet)>.05)w.push('XML ödenecek toplamı ile hesaplanan toplam uyuşmuyor.');
    if(Number.isFinite(rec.sourceBase)&&Math.abs(calculated.base-rec.sourceBase)>.05)w.push('XML matrahı ile satır toplamı uyuşmuyor.');
    if(Number.isFinite(rec.sourceVat)&&Math.abs(calculated.vat-rec.sourceVat)>.05)w.push('XML KDV tutarı ile satır KDV toplamı uyuşmuyor.');
    rec.warnings=w;rec.status=w.length?'review':'ready';
    if(activeCompany!=='PUSULA'&&!w.length)rec.lines.forEach(function(l){s150RememberService(rec,l);});
    if(rec.lines.some(function(l){return !!s150ServiceWarning(rec,l);})){rec.linesOpen=true;}
    return rec.status;
  }
  function totals(rec){var base=0,vat=0;(rec.lines||[]).forEach(function(l){var b=round2((+l.quantity||0)*(+l.price||0));base+=b;vat+=round2(b*(+l.vat||0)/100*(1-(+l.withholdingRate||0)/100));});return{base:round2(base),vat:round2(vat),net:round2(base+vat)};}
  function round2(n){return Math.round((n+1e-9)*100)/100;}

  function render(){
    if(s102Busy){document.getElementById('s79XmlBtn').disabled=true;document.getElementById('s79Total').textContent=state.records.length;s152RenderCounters();return;}
    state.records.forEach(function(r){if(r.status!=='reading'&&r.status!=='error')evaluate(r);});
    var ready=state.records.filter(function(r){return r.status==='ready';}),review=state.records.filter(function(r){return r.status==='review';}),errors=state.records.filter(function(r){return r.status==='error';});
    document.getElementById('s79Total').textContent=state.records.length;document.getElementById('s79Ready').textContent=ready.length;document.getElementById('s79Review').textContent=review.length;document.getElementById('s79Error').textContent=errors.length;document.getElementById('s79Amount').textContent=money(ready.reduce(function(s,r){return s+totals(r).net;},0));document.getElementById('s79XmlBtn').disabled=!ready.length||ready.length!==state.records.length||s102Busy;
    var filterCounts={all:state.records.length,ready:ready.length,review:review.length,error:errors.length},filterLabels={all:'Tümü',ready:'Hazır',review:'Kontrol Gerekli',error:'Hata'};
    document.querySelectorAll('#s79Filters [data-filter]').forEach(function(b){var key=b.dataset.filter;b.textContent=filterLabels[key]+' ('+filterCounts[key]+')';b.classList.toggle('active',!state.issueFilter&&key===state.filter);});
    var shown=s152Shown();
    document.getElementById('s79List').innerHTML=shown.length?shown.map(cardHtml).join(''):state.issueFilter?'<div class="s79-empty" role="status"><b>Bu Türde Sorun Kalmadı</b><p><button type="button" class="s79-btn" data-clear-issue>Tüm Faturaları Göster</button></p></div>':'<div class="s79-empty">Bu filtrede gösterilecek fatura yok.</div>';
    s152RenderCounters();
    s150Flush();renderMonth();s151RenderMemory();s156Persist();
  }
  function statusInfo(r){if(r.status==='reading')return{c:'review',t:'Okunuyor…'};if(r.status==='ready')return{c:'ready',t:'XML\'e hazır'};if(r.status==='error')return{c:'error',t:'Okunamadı'};return{c:'review',t:'Kontrol gerekli'};}
  function validationIssues(r){
    var issue={fields:{},lines:[]},f=issue.fields;
    if(!/^\d{2}\.\d{2}\.\d{4}$/.test(r.date))f.date=1;
    if(!r.docNo||(activeCompany==='KIB'&&!/^KIB/i.test(r.docNo))||(activeCompany==='PUSULA'&&!/^PUS/i.test(r.docNo)))f.docNo=1;
    if(!r.unvan)f.unvan=1;if(!r.vkn)f.vkn=1;if(!r.arpCode||s102Warnings(r).length)f.arpCode=1;
    var dup=r.docNo&&(state.records.filter(function(x){return x!==r&&x.docNo===r.docNo;}).length||state.history.some(function(x){return x.docNo===r.docNo;}));
    if(dup)f.docNo=1;
    (r.lines||[]).forEach(function(l){var x={};if(!String(l.sourceDescription||'').trim())x.sourceDescription=1;if(!l.code||s150ServiceWarning(r,l)){x.code=1;x.sourceDescription=1;x.lineDescription=1;}if(!s150Gl(l))x.glCode=1;if(!(l.quantity>0))x.quantity=1;if(!(l.price>0))x.price=1;if(!(l.vat>=0))x.vat=1;if(s177University(r)&&!s177Description(r,l)&&!s180VerifiedEmptyDescription(r,l))x.lineDescription=1;issue.lines.push(x);});
    if(r.sourceNet&&Math.abs(totals(r).net-r.sourceNet)>.05)issue.lines.forEach(function(x){x.price=1;});
    return issue;
  }
  function cardHtml(r){
    var st=statusInfo(r),t=totals(r),warn=r.error||r.warnings.join(' '),issues=validationIssues(r);
    return '<article class="s79-card status-'+st.c+' '+s151CardClasses(r)+(r.open?' open':'')+'" data-id="'+r.id+'"><div class="s79-summary" data-action="toggle">'+
      '<div class="s79-title"><strong>'+htmlEsc(r.unvan||r.fileName)+'</strong><small>'+htmlEsc(r.docNo||r.fileName)+'</small>'+ s151Badges(r)+'</div><div class="s79-cell"><label>Tarih</label><b>'+htmlEsc(r.date||'—')+'</b></div><div class="s79-cell"><label>Net toplam</label><b>'+money(t.net)+' ₺</b></div><div class="s79-cell"><label>Satır</label><b>'+r.lines.length+'</b></div><span class="s79-status '+st.c+'">'+st.t+'</span><button type="button" class="s79-expand" aria-label="Fatura ayrıntısını aç">'+(r.open?'−':'+')+'</button></div>'+
      '<div class="s79-detail"><div class="s79-grid">'+field(r,'date','Tarih',r.date,'',issues.fields.date)+field(r,'docNo','Belge No',r.docNo,'',issues.fields.docNo)+field(r,'unvan','Cari Unvan',r.unvan,'wide',issues.fields.unvan)+(activeCompany==='PUSULA'?'':field(r,'vkn','Alıcı VKN',r.vkn,'',issues.fields.vkn)+field(r,'arpCode','Cari Hesap Kodu',r.arpCode,'',issues.fields.arpCode))+'</div>'+
      (activeCompany==='PUSULA'?s185Overview(r,issues):'')+s156Actions('record',r.s156Editing,r.s156Undo)+s102ReviewHtml(r)+s151WarningHtml(r)+'<div class="s79-row-head"><b>Fatura satırları ('+r.lines.length+')</b><button type="button" class="s79-btn" data-action="lines">'+(r.linesOpen?'Satırları gizle':'Satırı göster / düzelt')+'</button></div><div class="s79-lines'+(r.linesOpen?' open':'')+'">'+(activeCompany==='PUSULA'?'<div class="s185-tax">'+field(r,'vkn','Alıcı VKN',r.vkn,'',issues.fields.vkn)+'</div>':'')+r.lines.map(function(l,i){return lineHtml(r,l,i,issues.lines[i]||{});}).join('')+'</div><div class="s79-card-foot"><button type="button" class="s79-btn s79-pdf-link" data-action="source"'+(state.fileUrls[r.id]?'':' disabled title="Kaynak belgeyi yeniden yükleyin"')+'>'+(r.sourceKind==='xml'?'Orijinal XML’i aç':'PDF’yi aç')+'</button><button type="button" class="s79-btn danger" data-action="delete">Listeden kaldır</button></div></div></article>';
  }
  function s185Overview(r,issues){
    var pairs=r.lines.map(function(line,i){var l=Object.assign({},line,line.s156Draft||{}),source=String(l.pdfDescription||l.sourceDescription||'').trim(),master=String(l.masterDef||'').trim(),suffix=r.lines.length>1?' · '+(i+1)+'. satır':'';return '<div class="s185-pair"><div class="s185-value'+(!source?' s185-missing':'')+'"><span>'+(r.sourceKind==='xml'?'XML’deki hizmet':'Belgedeki hizmet')+suffix+'</span><div>'+htmlEsc(source||'Okunamadı')+'</div></div><div class="s185-value'+(!master?' s185-missing':'')+'"><span>Logo hizmet kartı açıklaması'+suffix+'</span><div data-s185-master="'+i+'">'+htmlEsc(master||'Eksik')+'</div></div></div>';}).join('');
    if(!pairs)pairs='<div class="s185-empty">Hizmet satırı okunamadı.</div>';
    return '<div class="s185-overview">'+field(r,'arpCode','Cari Hesap Kodu',r.arpCode,'',issues.fields.arpCode)+'<div class="s185-pairs">'+pairs+'</div></div>';
  }
  function field(r,key,label,value,extra,problem){if(r.s156Draft&&Object.prototype.hasOwnProperty.call(r.s156Draft,key))value=r.s156Draft[key];return '<div class="s79-field '+(extra||'')+(problem?' s90-issue':'')+'"><label>'+label+(problem?' — KONTROL EDİN':'')+'</label><input data-field="'+key+'" value="'+htmlEsc(value)+'"></div>';}
  function lineHtml(r,l,i,issues){
    l=Object.assign({},l,l.s156Draft||{});
    function cls(k,base){return (base||'')+(issues[k]?' s90-issue':'');}
    var problem=s150ServiceWarning(r,l);
    return '<div class="s79-line'+(problem?' s150-description-issue':'')+'" data-line="'+i+'">'+
      '<div class="'+cls('code')+'"><label>Hizmet kodu</label><input data-line-field="code" value="'+htmlEsc(l.code)+'"></div>'+
      '<div class="'+cls('sourceDescription','s80-desc')+'"><label>'+(r.sourceKind==='xml'?'XML’deki hizmet':'PDF’deki açıklama')+'</label><input data-line-field="sourceDescription" readonly value="'+htmlEsc(l.pdfDescription||l.sourceDescription)+'"></div>'+
      '<div class="'+cls('quantity')+'"><label>Adet</label><input data-line-field="quantity" inputmode="decimal" value="'+htmlEsc(l.quantity)+'"></div><div><label>Birim</label><input data-line-field="unit" value="'+htmlEsc(l.unit)+'"></div>'+
      '<div class="'+cls('price')+'"><label>Birim fiyat</label><input data-line-field="price" inputmode="decimal" value="'+htmlEsc(unitAmount(l.price))+'"></div>'+
      '<div class="'+cls('lineDescription')+'"><label>Logo satır açıklaması</label><input data-line-field="lineDescription" value="'+htmlEsc(s177Description(r,l))+'"></div>'+
      '<div><label>KDV oranı (%)</label><input data-line-field="vat" inputmode="decimal" value="'+htmlEsc(l.vat)+'"></div><div><label>Tevkifat (%)</label><input data-line-field="withholdingRate" inputmode="decimal" value="'+htmlEsc(l.withholdingRate||0)+'"></div>'+
      '<div class="s80-desc s150-master"><label>Logo hizmet kartı açıklaması</label><input data-line-field="masterDef" value="'+htmlEsc(l.masterDef||'')+'"></div>'+
      '<div class="'+cls('glCode','s150-gl')+'"><label>Hizmet muhasebe hesabı</label><input data-line-field="glCode" value="'+htmlEsc(s150Gl(l))+'"></div>'+
      '<div class="s150-line-preview">Logo XML açıklaması: <strong>'+htmlEsc(s150ExportDescription(r,l)||'—')+'</strong> · KDV %'+htmlEsc(l.vat)+(l.withholdingRate?' · Tevkifat %'+htmlEsc(l.withholdingRate):'')+'</div>'+
      (problem?'<div class="s150-line-review" tabindex="-1">'+htmlEsc(problem)+'</div>':'')+s156Actions('line',l.s156Editing,l.s156Undo)+(activeCompany==='PUSULA'?s180MemoryButtons(r,l):'')+'</div>';

  }
  function invoiceXml(r){
    if(!/^120\.[0-9A-Za-z.]+$/.test(r.arpCode)||!/^120\.[0-9A-Za-z.]+$/.test(salesGlCode(activeCompany,r.arpCode)))throw new Error('Satış cari hesabı 120 ile başlamalıdır.');
    if(s177University(r)&&r.lines.some(function(l){return !s177Description(r,l)&&!s180VerifiedEmptyDescription(r,l);}))throw new Error('Şube açıklamasını tamamlayın veya boş bırakılacağını doğrulayın.');
    if(!s151CompanyKnown(activeCompany)||r.company&&r.company!==activeCompany||s151HardIssues(r).length)throw new Error('Cari veya firma çelişkisi çözülmeden XML oluşturulamaz.');
    if(!s156Profile(activeCompany))throw new Error('Bu firma için hesap planı ve XML profili tanımlanmalı.');
    var t=totals(r),month=String(r.date.split('.')[1]||''),year=String(r.date.split('.')[2]||''),isKib=s156Profile(activeCompany)==='KIB',rows=[];
    function tag(n,v,indent){rows.push((indent||'    ')+'<'+n+'>'+xmlEsc(v)+'</'+n+'>');}
    rows.push('  <INVOICE DBOP="INS" >');tag('TYPE','9');tag('NUMBER','');tag('DATE',r.date);tag('DOC_NUMBER',r.docNo);tag('ARP_CODE',r.arpCode);tag('GL_CODE',salesGlCode(activeCompany,r.arpCode));tag('VAT_RATE',dominantVat(r));tag('TOTAL_DISCOUNTED',fmtXml(t.base));tag('TOTAL_VAT',fmtXml(t.vat));tag('TOTAL_GROSS',fmtXml(t.base));tag('TOTAL_NET',fmtXml(t.net));if(!isKib)tag('PAYMENT_CODE','30');tag('CURRSEL_TOTALS','1');rows.push('    <DISPATCHES>\n    </DISPATCHES>');rows.push('    <TRANSACTIONS>');
    r.lines.forEach(function(l){var base=round2(l.quantity*l.price),vat=round2(base*l.vat/100*(1-(+l.withholdingRate||0)/100)),head=[['TYPE','4'],['MASTER_CODE',l.code]];if(!isKib)head.push(['OHP_CODE1','GM.01']);head=head.concat([['GL_CODE1',s150Gl(l)],['GL_CODE2',isKib?'391.01.002':l.withholdingRate?'391.01.003':'391.01.004'],['QUANTITY',fmtXmlUnit(l.quantity)],['PRICE',fmtXmlUnit(l.price)],['TOTAL',fmtXml(base)]]);rows.push('      <TRANSACTION>');head.forEach(function(x){tag(x[0],x[1],'        ');});tag('DESCRIPTION',s150ExportDescription(r,l),'        ');[['UNIT_CODE',l.unit||'ADET'],['UNIT_CONV1','1'],['UNIT_CONV2','1'],['VAT_RATE',fmtXml(l.vat)],['VAT_AMOUNT',fmtXml(vat)],['VAT_BASE',fmtXml(base)],['BILLED','1'],['TOTAL_NET',fmtXml(base)],['DIST_ORD_REFERENCE','0'],['MULTI_ADD_TAX','0'],['EDT_CURR','1'],['MONTH',month],['YEAR',year],['ADD_TAX_EFFECT_KDV','1'],['GUID',uuid()],['MASTER_DEF',l.masterDef||l.sourceDescription],['FOREIGN_TRADE_TYPE','0'],['DISTRIBUTION_TYPE_WHS','0'],['DISTRIBUTION_TYPE_FNO','0']].forEach(function(x){tag(x[0],x[1],'        ');});rows.push('      </TRANSACTION>');});
    rows.push('    </TRANSACTIONS>');rows.push('    <PAYMENT_LIST>\n      <PAYMENT>');var payment=[['INTERNAL_REFERENCE','0'],['DATE',isKib?r.date:addDays(r.date,30)],['MODULENR','4'],['TRCODE','9'],['TOTAL',fmtXml(t.net)]];if(!isKib)payment.push(['DAYS','30']);payment=payment.concat([['PROCDATE',r.date],['DATA_REFERENCE','0'],['DISCOUNT_DUEDATE',isKib?r.date:addDays(r.date,30)],['PAY_NO','1']]);payment.forEach(function(x){tag(x[0],x[1],'        ');});rows.push('        <DISCTRLIST>\n        </DISCTRLIST>\n        <DISCTRDELLIST>0</DISCTRDELLIST>\n      </PAYMENT>\n    </PAYMENT_LIST>');tag('DEDUCTIONPART1','2');tag('DEDUCTIONPART2','3');if(!isKib)tag('GRPFIRMTRANS','1');tag('AFFECT_RISK','0');tag('DOC_DATE',r.date);tag('GUID',uuid());tag('EDURATION_TYPE','0');tag('TOTAL_SERVICES',fmtXml(t.base));tag('EXIMVAT','0');tag('EARCHIVEDETR_INTPAYMENTTYPE','0');tag('EBOOK_DOCTYPE','99');rows.push('  </INVOICE>');return rows.join('\n');
  }
  function dominantVat(r){return r.lines.length?fmtXml(r.lines[0].vat):'20';}
  function fmtXml(n){n=round2(Number(n)||0);return Number.isInteger(n)?String(n):n.toFixed(2);}
  function fmtXmlUnit(n){return Number(n).toFixed(6).replace(/0+$/,'').replace(/\.$/,'');}
  function toISO(str){str=String(str||'').normalize('NFC');var bytes=new Uint8Array(str.length),lost=false;for(var i=0;i<str.length;i++){var cp=str.charCodeAt(i);if(ISO_MAP[cp]!==undefined)bytes[i]=ISO_MAP[cp];else if(cp<=255)bytes[i]=cp;else{bytes[i]=63;lost=true;}}return{bytes:bytes,lost:lost};}
  function downloadXml(){
    if(s102Busy){showNotice('XML okuma tamamlanmadan Logo dosyası üretilemez.');return;}
    var ready=state.records.filter(function(r){return evaluate(r)==='ready';}).sort(s102Compare);if(ready.length!==state.records.length){showNotice('XML indirilmedi: tüm faturaların cari/şube ve diğer kontrollerini tamamlayın. Eksik kayıtlar atlanarak aktarım yapılmaz.');render();return;}if(!ready.length){showNotice('XML üretmek için hazır fatura bulunmuyor. Sarı kayıtları kontrol edin.');render();return;}
    var xml='<?xml version="1.0" encoding="ISO-8859-9"?>\n<SALES_INVOICES>\n'+ready.map(invoiceXml).join('\n')+'\n</SALES_INVOICES>',parsed=new DOMParser().parseFromString(xml,'text/xml');if(parsed.querySelector('parsererror')){showNotice('XML doğrulama hatası oluştu; dosya indirilmedi.');return;}
    var enc=toISO(xml);if(enc.lost){showNotice('ISO-8859-9 ile kodlanamayan karakter bulundu; XML indirilmedi. İlgili açıklamaları düzeltin.');return;}
    var blob=new Blob([enc.bytes],{type:'application/xml'}),url=URL.createObjectURL(blob),a=document.createElement('a'),now=new Date(),filePrefix=activeCompany==='KIB'?'KIB':'Pusula';a.href=url;a.download=filePrefix+'_Satis_Faturalari_'+now.getFullYear()+String(now.getMonth()+1).padStart(2,'0')+String(now.getDate()).padStart(2,'0')+'.XML';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},1200);
    state.pendingExport=ready.map(function(r){var t=totals(r);return{company:activeCompany,docNo:r.docNo,tarih:isoDate(r.date),tutar:t.net,unvan:r.unvan,vkn:r.vkn,arpCode:r.arpCode,customerKey:r.vkn||r.arpCode||norm(r.unvan),createdAt:new Date().toISOString()};});updateCommitButton();showNotice(ready.length+' fatura XML olarak indirildi.');
  }
  function updateCommitButton(){var b=document.getElementById('s83CommitBtn'),n=state.pendingExport.length;b.style.display=n?'inline-block':'none';b.textContent=n?'✓ Logo\'ya Aktarıldı — '+n+' Faturayı Rapora Kaydet':'✓ Logo\'ya Aktarıldı — Rapor Geçmişine Kaydet';}
  function commitPendingExport(){
    if(!state.pendingExport.length)return;
    if(!confirm(state.pendingExport.length+' faturanın Logo\'ya başarıyla aktarıldığını ve aylık rapora kalıcı kaydedileceğini onaylıyor musunuz?'))return;
    state.pendingExport.forEach(function(item){var idx=state.history.findIndex(function(x){return x.docNo===item.docNo;});if(idx>=0)state.history[idx]=item;else state.history.push(item);});var n=state.pendingExport.length;state.pendingExport=[];saveHistory();updateCommitButton();renderMonth();try{fcUpdateMonthlySalesSummary();}catch(e){}showNotice(n+' fatura Logo\'ya aktarıldı olarak aylık rapora kaydedildi.');
  }
  var MONTH_NAMES=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
  function historyMonth(year,month){return state.history.filter(function(x){var d=new Date(x.tarih);return !isNaN(d)&&d.getFullYear()===+year&&d.getMonth()+1===+month;});}
  function historyCustomerKey(x){return String(x.customerKey||x.vkn||x.arpCode||norm(x.unvan));}
  function initReportSelectors(){
    var yearEl=document.getElementById('s82Year'),a=document.getElementById('s82MonthA'),b=document.getElementById('s82MonthB'),now=new Date(),years=[now.getFullYear()];
    state.history.forEach(function(x){var y=new Date(x.tarih).getFullYear();if(isFinite(y)&&years.indexOf(y)<0)years.push(y);});years.sort(function(x,y){return y-x;});
    var oldYear=yearEl.value;yearEl.innerHTML=years.map(function(y){return '<option value="'+y+'">'+y+'</option>';}).join('');yearEl.value=oldYear&&years.indexOf(+oldYear)>=0?oldYear:String(now.getFullYear());
    if(!a.options.length){a.innerHTML=MONTH_NAMES.map(function(n,i){return '<option value="'+(i+1)+'">'+n+'</option>';}).join('');a.value=String(now.getMonth()+1);b.innerHTML='<option value="">Karşılaştırma yok</option>'+MONTH_NAMES.map(function(n,i){return '<option value="'+(i+1)+'">'+n+'</option>';}).join('');}
  }
  function compactMoney(n){n=Number(n)||0;if(Math.abs(n)>=1000000)return (n/1000000).toLocaleString('tr-TR',{maximumFractionDigits:1})+' Mn ₺';if(Math.abs(n)>=1000)return (n/1000).toLocaleString('tr-TR',{maximumFractionDigits:0})+' B ₺';return money(n)+' ₺';}
  function verticalChart(title,items,valueKey,formatter){var max=Math.max.apply(null,items.map(function(x){return +x[valueKey]||0;}).concat([1]));return '<div class="s84-vchart"><h4>'+htmlEsc(title)+'</h4><div class="s84-columns">'+items.map(function(x){var v=+x[valueKey]||0,h=v?Math.max(5,v/max*100):1;return '<div class="s84-column '+(x.compare?'compare':'')+'" data-report-month="'+x.month+'" title="'+htmlEsc(x.label+': '+formatter(v))+'"><span class="s84-value">'+htmlEsc(formatter(v))+'</span><div class="s84-vbar" style="height:'+h+'%"></div><span class="s84-label">'+htmlEsc(x.shortLabel||x.label)+'</span></div>';}).join('')+'</div></div>';}
  function setReportMode(mode){state.reportMode=mode;document.querySelectorAll('[data-report-mode]').forEach(function(b){b.classList.toggle('active',b.dataset.reportMode===mode);});document.getElementById('s84MonthAWrap').style.display=mode==='annual'?'none':'flex';document.getElementById('s84MonthBWrap').style.display=mode==='compare'?'flex':'none';document.getElementById('s82ClearCompare').style.display=mode==='compare'?'inline-block':'none';document.getElementById('s83ClearMonth').textContent=mode==='annual'?'Seçili yılın raporunu temizle':'Seçili ayın raporunu temizle';}
  function renderMonth(){
    initReportSelectors();setReportMode(state.reportMode);var year=+document.getElementById('s82Year').value,ma=+document.getElementById('s82MonthA').value,mb=+document.getElementById('s82MonthB').value;if(state.reportMode==='compare'&&!mb){mb=ma===1?12:ma-1;document.getElementById('s82MonthB').value=String(mb);}var a=historyMonth(year,ma),b=mb?historyMonth(year,mb):[],sumA=a.reduce(function(s,x){return s+(+x.tutar||0);},0),sumB=b.reduce(function(s,x){return s+(+x.tutar||0);},0),panel=document.getElementById('s82Report');
    panel.classList.add('show');var kpis='',text='',chart='',newHtml='',historyList=a;
    if(state.reportMode==='annual'){
      var annual=MONTH_NAMES.map(function(n,i){var list=historyMonth(year,i+1),sum=list.reduce(function(s,x){return s+(+x.tutar||0);},0);return{month:i+1,label:n,shortLabel:n.slice(0,3),count:list.length,total:sum};}),yearCount=annual.reduce(function(s,x){return s+x.count;},0),yearTotal=annual.reduce(function(s,x){return s+x.total;},0),activeMonths=annual.filter(function(x){return x.count;}).length,customerSet={};state.history.filter(function(x){return new Date(x.tarih).getFullYear()===year;}).forEach(function(x){customerSet[historyCustomerKey(x)]=1;});
      document.getElementById('s82ReportTitle').textContent=year+' yıllık satış görünümü';text=yearCount?'Ocak–Aralık dönemi tek grafikte gösteriliyor. Bir aya tıklayarak o ayın ayrıntısına geçebilirsiniz.':'Bu yıl için Logo aktarımı onaylanmış fatura bulunmuyor.';kpis='<div class="s82-kpi blue"><b>'+yearCount+'</b><span>Yıllık fatura adedi</span></div><div class="s82-kpi green"><b>'+money(yearTotal)+' ₺</b><span>Yıllık toplam</span></div><div class="s82-kpi gold"><b>'+activeMonths+'</b><span>İşlem bulunan ay</span></div><div class="s82-kpi blue"><b>'+Object.keys(customerSet).length+'</b><span>Yıllık cari sayısı</span></div>';chart=yearCount?'<div class="s84-vcharts annual">'+verticalChart('12 aylık toplam tutar',annual,'total',compactMoney)+verticalChart('12 aylık fatura adedi',annual,'count',function(v){return String(v);})+'</div>':'<div class="s85-empty-chart"><b>Bu yıl için grafik verisi yok</b>Faturalar yalnızca Logo aktarımı onaylandıktan sonra burada gösterilir.</div>';historyList=a;
    }else if(state.reportMode==='compare'){
      var diff=sumA-sumB,countDiff=a.length-b.length,bKeys={};b.forEach(function(x){bKeys[historyCustomerKey(x)]=1;});var newMap={};a.forEach(function(x){var k=historyCustomerKey(x);if(k&&!bKeys[k])newMap[k]=x.unvan||x.arpCode||x.vkn;});var newNames=Object.keys(newMap).map(function(k){return newMap[k];});
      document.getElementById('s82ReportTitle').textContent=MONTH_NAMES[ma-1]+' – '+MONTH_NAMES[mb-1]+' '+year+' karşılaştırması';kpis='<div class="s82-kpi blue"><b>'+a.length+' / '+b.length+'</b><span>Fatura adedi</span></div><div class="s82-kpi green"><b>'+money(sumA)+' / '+money(sumB)+' ₺</b><span>Toplam tutarlar</span></div><div class="s82-kpi '+(diff>=0?'gold':'red')+'"><b>'+(diff>0?'+':'')+money(diff)+' ₺</b><span>Tutar farkı</span></div><div class="s82-kpi '+(newNames.length?'gold':'blue')+'"><b>'+newNames.length+'</b><span>Yeni cari</span></div>';
      text=MONTH_NAMES[ma-1]+', '+MONTH_NAMES[mb-1]+' ayına göre '+money(Math.abs(diff))+' ₺ '+(diff>0?'daha fazla':diff<0?'daha az':'aynı tutarda')+'; fatura adedi '+(countDiff>0?countDiff+' fazla':countDiff<0?Math.abs(countDiff)+' az':'aynı')+'.';
      var pair=[{month:ma,label:MONTH_NAMES[ma-1],count:a.length,total:sumA},{month:mb,label:MONTH_NAMES[mb-1],count:b.length,total:sumB,compare:true}];chart='<div class="s84-vcharts">'+verticalChart('Toplam tutar karşılaştırması',pair,'total',compactMoney)+verticalChart('Fatura adedi karşılaştırması',pair,'count',function(v){return String(v);})+'</div><div class="s84-legend"><span><i class="s84-dot"></i>'+htmlEsc(MONTH_NAMES[ma-1])+'</span><span><i class="s84-dot compare"></i>'+htmlEsc(MONTH_NAMES[mb-1])+'</span></div>';
      newHtml=newNames.length?'<b>Yeni cariler ('+newNames.length+')</b><br>'+newNames.map(htmlEsc).join('<br>'):'Karşılaştırılan aya göre yeni cari bulunmuyor.';
    }else{document.getElementById('s82ReportTitle').textContent=MONTH_NAMES[ma-1]+' '+year+' satış özeti';kpis='<div class="s82-kpi blue"><b>'+a.length+'</b><span>Fatura adedi</span></div><div class="s82-kpi green"><b>'+money(sumA)+' ₺</b><span>Toplam tutar</span></div>';text=a.length?MONTH_NAMES[ma-1]+' ayında '+a.length+' fatura Logo aktarımı onayıyla rapora kaydedildi.':'Bu ay için onaylanmış işlem kaydı bulunmuyor.';var single=[{month:ma,label:MONTH_NAMES[ma-1],count:a.length,total:sumA}];chart='<div class="s84-vcharts">'+verticalChart('Seçilen ayın toplam tutarı',single,'total',compactMoney)+verticalChart('Seçilen ayın fatura adedi',single,'count',function(v){return String(v);})+'</div>';}
    document.getElementById('s82ReportText').textContent=text;document.getElementById('s82Kpis').innerHTML=kpis;document.getElementById('s82Chart').innerHTML=chart;document.getElementById('s82NewCaris').innerHTML=newHtml;renderHistoryList(historyList);
  }
  function renderHistoryList(list){
    var box=document.getElementById('s83History');box.classList.toggle('open',state.historyOpen);document.getElementById('s83ToggleHistory').textContent=state.historyOpen?'Rapor kayıtlarını gizle':'Rapor kayıtlarını göster';
    if(!list.length){box.innerHTML='<div class="s83-history-empty">Seçili ayda rapora kaydedilmiş fatura yok.</div>';return;}
    box.innerHTML=list.slice().sort(function(a,b){return String(a.tarih).localeCompare(String(b.tarih));}).map(function(x){return '<div class="s83-history-row"><span><b>'+htmlEsc(x.docNo||'Belge no yok')+'</b><br>'+htmlEsc(x.tarih||'')+'</span><span>'+htmlEsc(x.unvan||x.arpCode||x.vkn||'Cari bilgisi yok')+'</span><b>'+money(x.tutar)+' ₺</b><button type="button" class="s79-btn danger" data-history-doc="'+encodeURIComponent(x.docNo||'')+'">Sil</button></div>';}).join('');
  }
  function clearSelectedMonth(){var year=+document.getElementById('s82Year').value,month=+document.getElementById('s82MonthA').value,isAnnual=state.reportMode==='annual',list=isAnnual?state.history.filter(function(x){return new Date(x.tarih).getFullYear()===year;}):historyMonth(year,month),period=isAnnual?String(year):MONTH_NAMES[month-1]+' '+year;if(!list.length){showNotice(period+' döneminde temizlenecek rapor kaydı yok.');return;}var total=list.reduce(function(s,x){return s+(+x.tutar||0);},0);if(!confirm(period+' dönemindeki '+list.length+' fatura ve '+money(total)+' ₺ rapor geçmişinden silinecek. Devam edilsin mi?'))return;state.history=state.history.filter(function(x){var d=new Date(x.tarih);return isAnnual?d.getFullYear()!==year:(d.getFullYear()!==year||d.getMonth()+1!==month);});saveHistory();renderMonth();try{fcUpdateMonthlySalesSummary();}catch(e){}showNotice(period+' rapor geçmişi temizlendi.');window.SWClearDone?.('s83ClearMonth');}

  function switchSalesCompany(company){
    if(!window.SWWorkspace.allows(company))return;
    if(s102Busy){showNotice('XML okuma bitene kadar firma değiştirilemez.');return;}
    if(!s151CompanyKnown(company)||!companyStates[company])return;
    activeCompany=company;state=companyStates[company];
    document.querySelectorAll('[data-sales-company]').forEach(function(b){var selected=b.dataset.salesCompany===company;b.classList.toggle('active',selected);b.classList.remove('disabled');var small=b.querySelector('small');if(small)small.textContent=selected?'AKTİF':'';});
    document.getElementById('s86PageDesc').textContent=company==='PUSULA'?window.SWWorkspace.names[company]+' satış e-faturalarını İzibiz XML\'lerinden oku, satırları kontrol et ve Logo Tiger 3 için toplu XML hazırla.':window.SWWorkspace.names[company]+' faturalarını görüntüle ve satırlarını düzenle. Logo aktarım kuralları bu firma için henüz tanımlanmadı.';
    document.querySelectorAll('#s79Filters [data-filter]').forEach(function(b){b.classList.toggle('active',b.dataset.filter===state.filter);});
    if(s156Ready){document.getElementById('s156Search').value=state.search||'';s151MemoryOpen=!!state.search;}updateCommitButton();showNotice('');render();
  }

  async function acceptFiles(list){
    if(s102Busy){showNotice('Önce mevcut XML grubunun okunmasını bekleyin.');return;}
    var files=Array.prototype.slice.call(list||[]).filter(function(f){return /\.(?:xml|zip)$/i.test(f.name);});
    if(!files.length){showNotice('İzibiz XML veya XML içeren ZIP dosyası seçin.');return;}s102Busy=true;
    document.querySelectorAll('[data-sales-company],#s79ClearBtn').forEach(function(b){b.disabled=true;});
    var added=0,skipped=0,failures=[];
    try{for(var i=0;i<files.length;i++){
      var file=files[i];showNotice((i+1)+' / '+files.length+' XML grubu okunuyor…');
      try{
        if(/\.xml$/i.test(file.name)){
          if(state.records.length>=MAX_FILES){skipped++;continue;}
          if(file.size>8*1024*1024)throw new Error('XML 8 MB sınırını aşıyor.');
          if(await s178ReadXml(new Uint8Array(await file.arrayBuffer()),file.name))added++;
        }else{
          if(typeof JSZip==='undefined')throw new Error('ZIP okuyucu yüklenemedi. XML dosyalarını doğrudan seçin.');
          var zip=await JSZip.loadAsync(file,{checkCRC32:true}),entries=Object.values(zip.files).filter(function(x){return !x.dir&&/\.xml$/i.test(x.name);}),size=0;
          if(!entries.length)throw new Error('ZIP içinde XML bulunamadı.');
          if(entries.length>MAX_FILES)throw new Error('ZIP içinde 500’den fazla XML var; daha küçük gruplar seçin.');
          for(var j=0;j<entries.length;j++){
            if(state.records.length>=MAX_FILES){skipped+=entries.length-j;break;}
            var entry=entries[j],entrySize=entry._data?.uncompressedSize||0;size+=entrySize;
            if(entrySize>8*1024*1024||size>100*1024*1024)throw new Error('ZIP açılmış boyut sınırını aşıyor.');
            try{if(await s178ReadXml(await entry.async('uint8array'),entry.name))added++;}
            catch(error){failures.push(entry.name+': '+error.message);}
          }
        }
      }catch(error){failures.push(file.name+': '+error.message);}
    }}finally{s102Busy=false;document.querySelectorAll('[data-sales-company],#s79ClearBtn').forEach(function(b){b.disabled=false;});render();var count=state.records.filter(function(r){return r.status!=='ready';}).length;showNotice(added+' XML içe aktarıldı.'+(skipped?' '+skipped+' XML 500 fatura sınırına takıldı.':'')+(failures.length?' '+failures.length+' dosya okunamadı: '+failures.slice(0,3).join(' | '):'')+(count?' '+count+' fatura kontrol bekliyor. Renkli alanları açıp düzeltebilirsin.':''));}
  }

  var drop=document.getElementById('s79Drop'),input=document.getElementById('s79Files');drop.addEventListener('click',function(){input.click();});input.addEventListener('change',function(){acceptFiles(input.files);input.value='';});['dragenter','dragover'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.add('drag');});});['dragleave','drop'].forEach(function(ev){drop.addEventListener(ev,function(e){e.preventDefault();drop.classList.remove('drag');});});drop.addEventListener('drop',function(e){acceptFiles(e.dataTransfer.files);});
  document.getElementById('s148Sort').addEventListener('change',render);
  document.getElementById('s79Filters').addEventListener('click',function(e){var b=e.target.closest('[data-filter]');if(!b)return;state.filter=b.dataset.filter;state.issueFilter='';this.querySelectorAll('[data-filter]').forEach(function(x){x.classList.toggle('active',x===b);});render();});
  ['s82Year','s82MonthA','s82MonthB'].forEach(function(id){document.getElementById(id).addEventListener('change',renderMonth);});document.getElementById('s84ViewTabs').addEventListener('click',function(e){var b=e.target.closest('[data-report-mode]');if(!b)return;setReportMode(b.dataset.reportMode);renderMonth();});document.getElementById('s82ClearCompare').addEventListener('click',function(){state.reportMode='single';document.getElementById('s82MonthB').value='';renderMonth();});document.getElementById('s82Chart').addEventListener('click',function(e){var col=e.target.closest('[data-report-month]');if(!col)return;document.getElementById('s82MonthA').value=col.dataset.reportMonth;state.reportMode='single';renderMonth();});document.getElementById('s79XmlBtn').addEventListener('click',downloadXml);document.getElementById('s83CommitBtn').addEventListener('click',commitPendingExport);
  document.getElementById('s83ToggleHistory').addEventListener('click',function(){state.historyOpen=!state.historyOpen;renderMonth();});document.getElementById('s83ClearMonth').addEventListener('click',clearSelectedMonth);document.getElementById('s83History').addEventListener('click',function(e){var b=e.target.closest('[data-history-doc]');if(!b)return;var doc=decodeURIComponent(b.dataset.historyDoc||''),item=state.history.find(function(x){return x.docNo===doc;});if(!item)return;if(!confirm((item.docNo||'Bu kayıt')+' rapor geçmişinden silinsin mi?'))return;state.history=state.history.filter(function(x){return x!==item;});saveHistory();renderMonth();try{fcUpdateMonthlySalesSummary();}catch(err){}showNotice((item.docNo||'Kayıt')+' rapor geçmişinden silindi.');});
  document.getElementById('s79ClearBtn').addEventListener('click',function(){if(activeCompany==='PUSULA'){s182Clear();return;}Object.keys(state.fileUrls).forEach(function(k){URL.revokeObjectURL(state.fileUrls[k]);});state.fileUrls={};state.records=[];state.pendingExport=[];state.filter='all';state.issueFilter='';state.search='';if(s156Ready)document.getElementById('s156Search').value='';showNotice('');render();window.SWClearDone?.('s79ClearBtn');});
  document.querySelectorAll('[data-sales-company]').forEach(function(b){b.addEventListener('click',function(){switchSalesCompany(b.dataset.salesCompany);});});
  var pdfModal=document.getElementById('s80PdfModal'),pdfViewer=document.getElementById('s80PdfViewer');
  var pdfCanvas=document.getElementById('s90PdfCanvas'),pdfZoomLabel=document.getElementById('s90PdfZoom'),pdfDoc=null,pdfPage=null,pdfFitScale=1,pdfZoom=1,pdfRenderTask=null,pdfOpenToken=0;
  function fitPdfScale(){
    if(!pdfPage)return 1;
    var base=pdfPage.getViewport({scale:1}),w=Math.max(120,pdfViewer.clientWidth-36),h=Math.max(120,pdfViewer.clientHeight-84);
    return Math.min(w/base.width,h/base.height);
  }
  async function renderPdfPage(resetFit){
    if(!pdfPage||!pdfCanvas)return;
    if(resetFit)pdfFitScale=fitPdfScale();
    if(pdfRenderTask){try{pdfRenderTask.cancel();}catch(e){}}
    var viewport=pdfPage.getViewport({scale:pdfFitScale*pdfZoom}),ratio=Math.min(window.devicePixelRatio||1,2),ctx=pdfCanvas.getContext('2d');
    pdfCanvas.width=Math.ceil(viewport.width*ratio);pdfCanvas.height=Math.ceil(viewport.height*ratio);
    pdfCanvas.style.width=Math.ceil(viewport.width)+'px';pdfCanvas.style.height=Math.ceil(viewport.height)+'px';
    pdfZoomLabel.textContent=Math.round(pdfZoom*100)+'%';
    var task=pdfPage.render({canvasContext:ctx,viewport:viewport,transform:ratio===1?null:[ratio,0,0,ratio,0,0]});pdfRenderTask=task;
    try{await task.promise;}catch(err){if(!err||err.name!=='RenderingCancelledException')throw err;}finally{if(pdfRenderTask===task)pdfRenderTask=null;}
  }
  async function openPdf(url){
    if(!url)return;
    var token=++pdfOpenToken;pdfModal.classList.add('open');pdfModal.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';pdfZoom=1;pdfZoomLabel.textContent='100%';
    try{
      await new Promise(function(resolve){requestAnimationFrame(resolve);});
      pdfDoc=await pdfjsLib.getDocument({url:url,isEvalSupported:false}).promise;if(token!==pdfOpenToken)return;
      pdfPage=await pdfDoc.getPage(1);if(token!==pdfOpenToken)return;
      await renderPdfPage(true);pdfViewer.scrollTop=0;pdfViewer.scrollLeft=0;
    }catch(err){if(token===pdfOpenToken){closePdf();showNotice('PDF önizleme açılamadı. Dosyayı yeniden yükleyip tekrar deneyin.','err');}}
  }
  function closePdf(){
    ++pdfOpenToken;if(pdfRenderTask){try{pdfRenderTask.cancel();}catch(e){}}pdfRenderTask=null;
    if(pdfDoc){try{pdfDoc.destroy();}catch(e){}}pdfDoc=null;pdfPage=null;
    if(pdfCanvas){pdfCanvas.width=1;pdfCanvas.height=1;pdfCanvas.style.width='';pdfCanvas.style.height='';}
    pdfModal.classList.remove('open');pdfModal.setAttribute('aria-hidden','true');document.body.style.overflow='';
  }
  document.getElementById('s90PdfMinus').addEventListener('click',function(){if(!pdfPage)return;pdfZoom=Math.max(.5,Math.round((pdfZoom-.2)*10)/10);renderPdfPage(false);});
  document.getElementById('s90PdfPlus').addEventListener('click',function(){if(!pdfPage)return;pdfZoom=Math.min(3,Math.round((pdfZoom+.2)*10)/10);renderPdfPage(false);});
  document.getElementById('s80PdfClose').addEventListener('click',closePdf);
  pdfModal.addEventListener('click',function(e){if(e.target===pdfModal)closePdf();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&pdfModal.classList.contains('open'))closePdf();});
  document.getElementById('s79List').addEventListener('click',function(e){if(e.target.closest('[data-clear-issue]')){s152ClearFilter();return;}var jump=e.target.closest('[data-issue-jump]');if(jump){var host=jump.closest('.s79-card'),record=state.records.find(function(x){return host&&x.id===host.dataset.id;});if(record)s152GoToIssue(record,jump.dataset.issueJump);return;}var card=e.target.closest('.s79-card');if(!card)return;var r=state.records.find(function(x){return x.id===card.dataset.id;});if(!r)return;var action=e.target.closest('[data-action]');if(!action)return;if(s156RowClick(e,r,action))return;if(action.dataset.action==='toggle'){r.open=!r.open;if(activeCompany==='PUSULA'){if(r.open)r.linesOpen=true;s180ShowPreview(r);if(window.matchMedia('(max-width:1100px)').matches)s180Preview.scrollIntoView({block:'start'});}}else if(action.dataset.action==='lines'){r.linesOpen=!r.linesOpen;}else if(action.dataset.action==='delete'){if(state.fileUrls[r.id])URL.revokeObjectURL(state.fileUrls[r.id]);delete state.fileUrls[r.id];state.records=state.records.filter(function(x){return x!==r;});}else if(action.dataset.action==='s102-confirm'){s102Confirm(r);}else if(action.dataset.action==='s150-confirm-service'){var box=action.closest('[data-line]');if(box)s150ConfirmService(r,r.lines[+box.dataset.line]);}else if(action.dataset.action==='source'&&state.fileUrls[r.id]){if(r.sourceKind==='xml')window.open(state.fileUrls[r.id],'_blank','noopener');else openPdf(state.fileUrls[r.id]);}render();});
  document.getElementById('s79List').addEventListener('change',s156DraftChange);
  render();
  function s149ReadRecipient(items){
    var sayin=items.find(function(x){return norm(x.str)==='SAYIN';});if(!sayin)return null;
    var top=sayin.transform[5],left=sayin.transform[4];
    var meta=items.filter(function(x){return x.transform[4]>left+180&&/OZELLESTIRME|SENARYO|FATURA TIPI/.test(norm(x.str));});
    var right=meta.length?Math.min.apply(null,meta.map(function(x){return x.transform[4];}))-12:left+280;
    var block=items.filter(function(x){return x.transform[4]>=left-4&&x.transform[4]<right&&x.transform[5]<top-2&&x.transform[5]>top-185;});
    var rows=groupedLines(block),end=rows.findIndex(function(x){return /\bVKN\s*:?\s*\d{10}\b/i.test(x);});
    if(end<1)return null;rows=rows.slice(0,end+1);
    var title=[];
    for(var i=0;i<rows.length-1;i++){
      var line=rows[i],n=norm(line);
      if(i&&/(?:\bMAH(?:ALLE(?:SI)?)?\b|\bMAH\.|\bCAD(?:DE(?:SI)?)?\b|\bCAD\.|\bSOK(?:AK|AGI)?\b|\bSOK\.|\bNO\s*[:.]|\bPK\s*[:.]|E-?POSTA|VERGI DAIRESI|\bTEL\s*:|\bFAX\s*:|\bBULVAR|\bCADDES|\bSOKAK|\bAPARTMAN)/.test(n))break;
      title.push(line);
    }
    if(!title.length)return null;
    return {title:title.join(' ').trim(),text:rows.join(' ').slice(0,3000),vkn:(rows[end].match(/\b\d{10}\b/)||[])[0]};
  }
  function s149ExistingMatch(r){
    if(r.s102NeedsConfirmation||!r.s149PdfTitle||!r.arpCode||r.vkn!==r.s149PdfVkn)return false;
    var match=s151Lookup(activeCompany,r.vkn,r.s149PdfTitle,r.sourceAddress);
    if(match.code!==r.arpCode||!(match.known||match.branch&&match.candidates.length===1)||s151HardIssues(r).length)return false;
    return !s102Memory.some(function(x){return x.company===activeCompany&&s150MemoryIdentity(x)===s102Identity(r)&&(x.verified===false||x.arpCode!==r.arpCode);});
  }
  function s102LoadMemory(){try{var x=JSON.parse(s153Storage.getItem('fc_sales_branch_memory_v1')||'[]');return Array.isArray(x)?x.filter(s102ValidMemory):[];}catch(e){return [];}}
  function s102ValidMemory(x){return x&&s151CompanyKnown(x.company)&&typeof x.identity==='string'&&x.identity.length<6000&&typeof x.vkn==='string'&&/^\d{10,11}$/.test(x.vkn)&&typeof x.unvan==='string'&&typeof x.arpCode==='string'&&/^120\.[0-9A-Za-z.]+$/.test(x.arpCode);}
  function s102Identity(r){
    var title=r.sourceXmlTitle||r.s149PdfTitle||r.pdfTitle||r.s150OriginalTitle||r.unvan,raw=String(r.vkn||'')+'\u001f'+String(title||'')+'\u001f'+String(r.sourceRecipient||'');
    if(r.s150IdentityInput===raw)return r.s150IdentityValue;
    var identity=JSON.stringify([String(r.vkn||''),s150Text(title),s150Text(r.sourceRecipient||'')]);
    Object.defineProperty(r,'s150IdentityInput',{value:raw,writable:true,configurable:true});Object.defineProperty(r,'s150IdentityValue',{value:identity,writable:true,configurable:true});return identity;
  }
  function s102Signature(r){return s102Identity(r)+'|'+r.docNo+'|'+r.arpCode;}
  function s102Recipient(lines){
    var start=lines.findIndex(function(l){return /^\s*SAYIN\b/i.test(norm(l));});if(start<0)return '';
    var result=[];for(var i=start;i<Math.min(lines.length,start+12);i++){
      var l=lines[i].replace(/^\s*SAYIN\s*/i,'').trim();
      l=l.split(/Özelleştirme\s*No|Senaryo\s*:|Fatura\s*(?:No|Tarihi)|ETTN\s*:/i)[0].trim();
      if(l)result.push(l);if(/Özelleştirme\s*No|Senaryo\s*:|Fatura\s*(?:No|Tarihi)|ETTN\s*:/i.test(lines[i]))break;
    }return result.join(' ').slice(0,3000);
  }
  function s102Choose(vkn,title,flat,rules,single,docs,docNo){
    var names=norm(title),codes=[];
    rules.forEach(function(pair){if(names.indexOf(pair[0])>=0&&codes.indexOf(pair[1])<0)codes.push(pair[1]);});
    // A branch hint is only a suggestion. The whole PDF is never a branch selector.
    if(rules.length){s102LastMatch={branch:true,candidates:codes,reason:codes.length>1?'Unvanda birden fazla şube adayı var.':codes.length===1?'Şube kodu önerildi; PDF alıcısı ve Logo kartını doğrulayın.':'Şube kesin belirlenemedi; Logo cari kodunu girin.'};return codes.length===1?codes[0]:'';}
    var code=single[vkn]||docs[docNo]||'';s102LastMatch={branch:false,known:!!single[vkn],reason:code?'Kod önerisi var; bu alıcının unvanı/şubesi henüz doğrulanmadı.':'Cari kodu tanınmadı.'};return code;
  }
  function s102Restore(r){
    if(activeCompany!=='PUSULA')return;
    var matches=s102Memory.filter(function(x){return x.company===activeCompany&&s150MemoryIdentity(x)===s102Identity(r);});
    var codes=Array.from(new Set(matches.map(function(x){return x.arpCode;})));
    if(codes.length===1&&matches.every(function(x){return x.verified!==false;})&&r.sourceRecipient){
      r.arpCode=codes[0];if(matches[0].unvan)r.unvan=matches[0].unvan;r.s102FromMemory=true;
      if(!s151HardIssues(r).length){r.s102Confirmed=s102Signature(r);r.s102NeedsConfirmation=false;}else{r.s102Confirmed='';r.s102NeedsConfirmation=true;}
    }
    if(codes.length>1||matches.some(function(x){return x.verified===false;})){r.s102Confirmed='';r.s102NeedsConfirmation=true;}
  }
  function s102Related(r){
    return state.records.filter(function(x){return x!==r&&x.vkn&&x.vkn===r.vkn&&s102Identity(x)!==s102Identity(r);})
      .concat(s102Memory.filter(function(x){return x.company===activeCompany&&x.vkn===r.vkn&&s150MemoryIdentity(x)!==s102Identity(r);}))
      .concat(state.history.filter(function(x){return x.vkn&&x.vkn===r.vkn&&norm(x.unvan)!==norm(r.unvan);}));
  }
  function s102Warnings(r){
    var w=s151HardIssues(r),m=r.s102Match||(r.sourceKind==='xml'?s151Lookup(activeCompany,r.sourceVkn||r.vkn,s151Title(r),r.sourceAddress):{}),confirmed=r.s102Confirmed===s102Signature(r);
    if(!confirmed&&s149ExistingMatch(r))confirmed=true;
    if(!confirmed&&!w.length&&r.sourceKind==='xml'&&r.arpCode===m.code&&(m.known||m.branch&&m.candidates.length===1))confirmed=true;
    if(!w.length&&!confirmed)w.push('YENİ / BELİRSİZ CARİ: '+(m.reason||'XML alıcısının cari kodunu tanıtın.'));
    if(r.arpCode&&!/^120\.[0-9A-Za-z.]+$/.test(r.arpCode))w.push('Satış cari kodu 120 ile başlamalıdır; 320 alış cari koduyla satış XML’i oluşturulamaz.');
    return w;
  }
  function s102AutoSave(r){
    if(!r.unvan||!/^\d{10,11}$/.test(r.vkn)||!/^120\.[0-9A-Za-z.]+$/.test(r.arpCode))return;
    var problems=s151HardIssues(r,true);if(problems.length){r.s102Confirmed='';r.s102NeedsConfirmation=true;showNotice(problems.join(' '));return;}
    s102Confirm(r);
  }
  function s102ReviewHtml(r){return s102Warnings(r).length?'<div class="s102-review"><b>'+(r.sourceKind==='xml'?'XML':'PDF')+' alıcısı:</b> '+htmlEsc(r.sourceRecipient||'Okunamadı')+'</div>':'';}
  function s102Confirm(r){
    if(!r.unvan||!/^\d{10,11}$/.test(r.vkn)||!/^120\.[0-9A-Za-z.]+$/.test(r.arpCode)){showNotice('Alıcı unvanı, VKN ve geçerli cari kodunu doldurun.');return;}
    var problems=s151HardIssues(r,true);if(problems.length){showNotice(problems.join(' '));r.s102Confirmed='';r.s102NeedsConfirmation=true;return;}
    if(!r.sourceRecipient){showNotice('XML alıcısı okunamadığı için eşleşme hatırlanamaz.');return;}
    s151Checkpoint(activeCompany,'Cari eşleşmesi düzeltildi / tanıtıldı');
    if(s151SaveBranch(r))showNotice('Cari eşleşmesi yalnızca '+SALES_COMPANIES[activeCompany].label+' için kaydedildi. Aynı alıcı tekrar sorulmayacak.');
  }
  function s102Compare(a,b){return isoDate(a.date).localeCompare(isoDate(b.date))||String(a.docNo).localeCompare(String(b.docNo),'en',{numeric:true,sensitivity:'base'});}
  // v150: recipient identities and multiple service variants, isolated by company.
  function s150Text(value){return norm(value).replace(/[^A-Z0-9]+/g,' ').trim();}
  function s150MemoryIdentity(x){return s102Identity(x);}
  function s150Description(value){
    return s150Text(String(value||'').replace(/\b\d{1,2}[./-]\d{1,2}[./-]20\d{2}\b/g,' '))
      .replace(/\b(?:OCAK|SUBAT|MART|NISAN|MAYIS|HAZIRAN|TEMMUZ|AGUSTOS|EYLUL|EKIM|KASIM|ARALIK)\b/g,' ')
      .replace(/\b20\d{2}\b/g,' ').replace(/\s+/g,' ').trim();
  }
  function s150Gl(l){if(!s151CompanyKnown(activeCompany))return '';return String(l.glCode||(s156ServiceGL(activeCompany)[l.code]||s156DefaultGL(activeCompany))||'').trim();}
  function s150ExportDescription(r,l){return s177Description(r,l);}
  function s150ValidService(x){return x&&s151CompanyKnown(x.company)&&typeof x.identity==='string'&&x.identity.length<6000&&/^120\.[0-9A-Za-z.]+$/.test(x.arpCode)&&typeof x.description==='string'&&!!x.description&&x.description.length<4000&&/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(x.code)&&typeof x.masterDef==='string'&&!!x.masterDef.trim()&&typeof x.lineDescription==='string'&&/^\d{3}(?:\.[0-9A-Za-z]+)+$/.test(x.glCode);}
  function s150LoadServices(){try{var a=JSON.parse(s153Storage.getItem('fc_sales_service_memory_v1')||'[]');return Array.isArray(a)?a.filter(s150ValidService):[];}catch(e){return [];}}
  function s150Profile(r){return s150Services.filter(function(x){return x.company===activeCompany&&x.identity===s102Identity(r)&&x.arpCode===r.arpCode;});}
  function s150ServiceEntries(r,l){var desc=s150Description(l.pdfDescription||l.sourceDescription);return s150Profile(r).filter(function(x){return x.description===desc;});}
  function s150ServiceSignature(l){return JSON.stringify([String(l.code||''),s150Text(l.masterDef),s150Gl(l)]);}
  function s150ApplyService(r,l){
    if(activeCompany!=='PUSULA')return;
    if(l.s150Edited)return;
    var matches=s150ServiceEntries(r,l),signatures=Array.from(new Set(matches.map(s150ServiceSignature)));
    if(signatures.length!==1||matches.some(function(x){return x.forgotten;}))return;
    var x=matches[0];l.code=x.code;l.masterDef=x.masterDef;l.glCode=x.glCode;
    l.lineDescription=x.usePdfDescription?l.sourceDescription:s150CurrentPeriod(x,l);l.s150FromMemory=true;l.s180MemoryApplied=true;
  }
  function s150CurrentPeriod(entry,line){
    var result=entry.lineDescription,old=String(entry.sourceDescription||''),current=String(line.pdfDescription||line.sourceDescription||'');
    // Adapt only explicit period tokens found in both PDFs; never invent a period from the invoice date.
    var months=['OCAK','SUBAT','MART','NISAN','MAYIS','HAZIRAN','TEMMUZ','AGUSTOS','EYLUL','EKIM','KASIM','ARALIK'];
    var patterns=[/\b\d{1,2}[./-]\d{1,2}[./-]20\d{2}\b/g,/[A-Za-zÇĞİÖŞÜçğıöşü]+/g,/\b20\d{2}\b/g];
    patterns.forEach(function(pattern,index){
      function selected(value){return index!==1||months.indexOf(norm(value))>=0;}
      var before=(old.match(pattern)||[]).filter(selected),after=(current.match(pattern)||[]).filter(selected);
      if(!before.length||before.length!==after.length)return;
      result=result.replace(pattern,function(token){var positions=[];before.forEach(function(value,i){if(norm(value)===norm(token))positions.push(i);});if(!positions.length)return token;var replacements=Array.from(new Set(positions.map(function(i){return after[i];})));return replacements.length===1?replacements[0]:token;});
    });return result;
  }
  function s150Builtin(r,l){
    if(activeCompany!=='PUSULA')return false;
    if(r.sourceKind==='xml'&&activeCompany==='PUSULA'&&!l.s150Edited){
      var source=String(l.pdfDescription||l.sourceDescription||''),expected=serviceForDescription(source),special=r.s149Withholding&&((l.code==='P01.17'&&/HBYS\s+BAKIM\s+BEDEL[Iİ]/i.test(source))||(l.code==='P01.34'&&/HBYS\s+L[Iİ]SANS\s+K[Iİ]RALAMA\s+BEDEL[Iİ]/i.test(source)));
      var knownDct=/HBYS\s+L[İI]SANS\s+BAKIM\s+BEDEL[İI]/i.test(source)&&((r.vkn==='2710839371'&&l.code==='P01.14')||(r.vkn==='2720805474'&&l.code==='P01.12'));
      if((special||knownDct||expected&&expected.code===l.code)&&s150Text(l.masterDef)===s150Text(s156Defs(activeCompany)[l.code]))return true;
    }
    var n=s150Description(l.pdfDescription||l.sourceDescription),known={
       'P01.09':['PACS KIRA BEDELI'], 'P01.17':['HBYS BAKIM BEDELI'], 'P01.23':['MOBIL UYGULAMA BAKIM BEDELI'], 'P01.32':['ELIS AYLIK KIRA BEDELI'],
      'P02.14':['LABORATUAR YAZILIMI COMED LIS'],
      'P04.01':['ENTEGRASYON GELISTIRME BAKIM BEDELI'],
      'P09.01':['ALLIANZ SIGORTA ENTEGRASYON BAKIM DESTEK HIZMETLERI BEDELI'],
      'P06.02':['AYLIK BAKIM GUNCELLEME BEDELI'], 'P01.13':['EK GELISTIRME BEDELI'],
      'P01.34':['HBYS LISANS KIRALAMA KDV TEVKIFAT BEDELI'],
      'P01.14':['HBYS LISANS KIRALAMA BEDELI','HBYS LISANS KIRA BEDELI','HBYS KIRALAMA BEDELI','HBYS KIRA BEDELI','LISANS KIRALAMA BEDELI','LISANS KIRA BEDELI'],
      'P01.12':['HBYS HIZMET BEDELI','HBYS BAKIM BEDELI','MERKEZ BAKIM BEDELI','MERKEZ HBYS BAKIM BEDELI','HASTANE BILGI YONETIM SISTEMI BAKIM BEDELI']
    },list=known[l.code]||[],defs=s156Defs(activeCompany);
    if(!defs[l.code]||s150Text(l.masterDef)!==s150Text(defs[l.code])||l.s150Edited)return false;
    return list.some(function(base){
      if(n===base)return true;
      // Only a known recipient branch may extend a built-in service description.
      var suffix=n.indexOf(base+' ')===0?n.slice(base.length+1):'';
      return !!suffix&&suffix===s150Description(inferLineDescription(r.s149PdfTitle||r.unvan));
    });
  }
  function s150ServiceWarning(r,l){
    if(!s150Description(l.pdfDescription||l.sourceDescription))return 'Kaynak XML hizmet açıklaması okunamadı.';
    if(!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(l.code||''))return 'Hizmet kodunu girin.';
    if(!String(l.masterDef||'').trim())return 'Logo hizmet kartı açıklamasını girin.';
    if(!/^\d{3}(?:\.[0-9A-Za-z]+)+$/.test(s150Gl(l)))return 'Hizmet muhasebe hesabını girin.';
    var entries=s150ServiceEntries(r,l),signatures=Array.from(new Set(entries.map(s150ServiceSignature)));
    if(entries.some(function(x){return x.forgotten;}))return 'Bu açıklamanın eşleşmesi unutuldu; doğru hizmet ve açıklamayı bir kez hatırlatın.';
    if(signatures.length>1)return 'Bu XML hizmeti için hafızada çelişen eşleşmeler var; doğru kodu seçip kaydedin.';
    if(entries.length){var same=s150ServiceSignature(entries[0])===s150ServiceSignature(l);if(activeCompany==='PUSULA')same=same&&s150Text(s177Description(r,l))===s150Text(entries[0].usePdfDescription?l.sourceDescription:s150CurrentPeriod(entries[0],l));return same?'':'XML hizmetinin hatırlanan Logo kodu veya açıklaması değişti; kontrol edin.';}
    if(activeCompany==='PUSULA'&&s150Profile(r).some(function(x){return !x.forgotten;}))return 'Bu cari için yeni / farklı satır açıklaması. Logo hizmet kodunu ve açıklamasını kontrol edip kaydedin.';
    if(activeCompany==='PUSULA'&&s177Description(r,l))return 'Logo satır açıklamasını örnekle karşılaştırıp hafızaya kaydedin.';
    if((r.sourceKind==='xml'||!s150Profile(r).length)&&s150Builtin(r,l))return '';
    return 'Yeni XML hizmeti. Logo hizmet kodunu ve açıklamasını kontrol edip kaydedin.';
  }
  function s150RememberService(r,l){
    if(!r.sourceRecipient||s102Warnings(r).length)return false;
    var item=s155ServiceItem(r,l);
    if(!s150ValidService(item))return false;
    var entries=s150ServiceEntries(r,l);
    if(entries.length===1&&!entries[0].forgotten&&s150ServiceSignature(entries[0])===s150ServiceSignature(item))return true;
    s150Services=s150Services.filter(function(x){return !(x.company===item.company&&x.identity===item.identity&&x.arpCode===item.arpCode&&x.description===item.description);});
    s150Services.push(item);s150Dirty=true;return true;
  }
  function s150ConfirmService(r,l){
    if(s102Warnings(r).length){showNotice('Önce bu faturanın belirsiz cari / şube eşleşmesini düzeltin; açıklama doğru cariye kaydedilsin.');return;}
    if(!s150ValidService(s155ServiceItem(r,l))){showNotice('PDF açıklaması, hizmet kodu, Logo hizmet açıklaması ve muhasebe hesabını doldurun.');return;}
    s151Checkpoint(activeCompany,'Açıklama eşleşmesi hatırlandı / düzeltildi');
    if(!s150RememberService(r,l)){showNotice('PDF açıklaması, hizmet kodu, Logo hizmet açıklaması ve muhasebe hesabını doldurun.');return;}
    state.records.forEach(function(other){other.lines.forEach(function(line){if(other!==r||line!==l)s150ApplyService(other,line);});});
    showNotice('Bu açıklama ayrı bir hizmet alternatifi olarak hatırlandı. Aynı cari ve açıklama sonraki aylarda yeniden sorulmayacak.');s150Flush();
  }
  function s150Flush(){if(!s150Dirty)return;try{s153Storage.setItem(s150ServiceKey,JSON.stringify(s150Services));s150Dirty=false;}catch(e){showNotice('Eşleşmeler bu oturumda kullanılıyor; tarayıcı kalıcı kaydedemedi. Eşleşme hafızasını yedekleyin.');}}
  function s150DescriptionBanner(r){return r.lines.some(function(l){return !!s150ServiceWarning(r,l);})?'<div class="s150-description-banner">Yeni veya farklı hizmet açıklaması var. Turuncu satırı XML ile karşılaştırıp doğru Logo kodunu kaydedin.</div>':'';}
  function s150DownloadMemory(){
    var data={format:'soyturk-works-memory',version:1,branches:s102Memory,services:s150Services};
    var url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='Soyturk_Works_Eslesme_Hafizasi.json';a.click();setTimeout(function(){URL.revokeObjectURL(url);},1000);
  }
  async function s150ImportMemory(file){
    try{
      var data=JSON.parse(await file.text());
      if(!['soyturk-works-memory','fatura-canavari-memory'].includes(data.format)||!Array.isArray(data.branches)||!Array.isArray(data.services)||!data.branches.every(s102ValidMemory)||!data.services.every(s150ValidService))throw new Error('Geçerli bir Soyturk Works eşleşme yedeği seçin.');
      Object.keys(SALES_COMPANIES).forEach(function(company){s151Checkpoint(company,'Hafıza yedeği yüklendi');});
      // Preserve competing choices as conflicts instead of silently picking a code.
      data.branches.forEach(function(x){if(!s102Memory.some(function(y){return JSON.stringify(x)===JSON.stringify(y);}))s102Memory.push(x);});
      data.services.forEach(function(x){if(!s150Services.some(function(y){return JSON.stringify(x)===JSON.stringify(y);}))s150Services.push(x);});
      s153Storage.setItem(s102MemoryKey,JSON.stringify(s102Memory));s150Dirty=true;s150Flush();
      Object.keys(companyStates).forEach(function(c){companyStates[c].records.forEach(function(r){r.s102Confirmed='';r.s102FromMemory=false;});});
      state.records.forEach(function(r){s102Restore(r);r.lines.forEach(function(l){s150ApplyService(r,l);});});render();showNotice(s151MigrationMessage||'Cari/şube ve açıklama hafızası yüklendi. Çelişen eşleşmeler kontrol için işaretlenir.');
    }catch(e){showNotice('Hafıza yüklenemedi: '+e.message);}
  }
  var s150Style=document.createElement('style');s150Style.textContent='#page-satis .s150-description-issue{border:2px solid #df8b19;background:#fff8e9}#page-satis .s150-description-banner,#page-satis .s150-new-description{background:#fff0cf;color:#824b00;padding:7px 10px;border-radius:6px;font-weight:700}#page-satis .s150-new-description{display:inline-block;margin-top:5px;font-size:11px}#page-satis .s150-line-review,#page-satis .s150-line-preview{grid-column:1/-1;font-size:12px;overflow-wrap:anywhere}#page-satis .s150-line-review{color:#824b00}#page-satis .s150-memory-tools{display:flex;gap:8px;flex-wrap:wrap;margin:0;flex-basis:100%;order:3}#page-satis .s150-master{grid-column:1/4}#page-satis .s150-gl{grid-column:4/-1}@media(max-width:1100px){#page-satis .s150-master,#page-satis .s150-gl{grid-column:auto}}';document.head.append(s150Style);
  var s150Tools=document.createElement('div');s150Tools.className='s150-memory-tools';s150Tools.innerHTML='<button class="s79-btn" type="button" id="s150Backup">Eşleşme hafızasını yedekle</button><button class="s79-btn" type="button" id="s150Restore">Eşleşme hafızasını yükle</button><input type="file" id="s150MemoryFile" accept=".json,application/json" hidden>';
  document.getElementById('s79Drop').parentNode.insertBefore(s150Tools,document.getElementById('s79Drop'));
  document.getElementById('s150Backup').addEventListener('click',s150DownloadMemory);
  document.getElementById('s150Restore').addEventListener('click',function(){document.getElementById('s150MemoryFile').click();});
  document.getElementById('s150MemoryFile').addEventListener('change',function(e){if(e.target.files[0])s150ImportMemory(e.target.files[0]);e.target.value='';});

  function s151CompanyKnown(company){return !!(SALES_COMPANIES&&Object.prototype.hasOwnProperty.call(SALES_COMPANIES,company));}
  function s151Title(r){return r.sourceXmlTitle||r.s149PdfTitle||r.pdfTitle||r.s150OriginalTitle||r.unvan||'';}
  function s151Lookup(company,vkn,title,address){
    if(!s151CompanyKnown(company))return {code:'',known:false,branch:false,candidates:[],reason:'Firma için ayrı hesap planı tanımlanmalı.'};
    var names=s150Text(title),rules=company==='PUSULA'?(SALES_BRANCH_RULES.PUSULA[vkn]||[]):[],codes=[];
    // Pusula's verified chart intentionally uses one customer account for these units.
    if(company==='PUSULA'&&vkn==='4810552613')rules=['SUAM DIS','SEFAKOY','SUAM ESENLER','SUAM CAMLICA','PENDIK'].map(function(name){return [name,CUSTOMER_BY_VKN[vkn]];});
    if(company==='PUSULA'&&vkn==='6200443970'){
      // The generic hospital title can coexist with Nisa in the legal title.
      // Explicit, conflicting branch names must still remain ambiguous.
      var explicit=[['NISA','120.01.185'],['MEGA HASTANESI','120.01.050'],['ACIBADEM BOLGE','120.01.206'],['KOSUYOLU','120.01.184']];
      explicit.forEach(function(pair){if((' '+names+' ').indexOf(' '+pair[0]+' ')>=0&&codes.indexOf(pair[1])<0)codes.push(pair[1]);});
    }
    if(!codes.length)rules.forEach(function(pair){if(vkn==='7420398563'&&pair[0]==='LIV SUBESI'&&names.includes('VADI LIV'))return;if((' '+names+' ').indexOf(' '+s150Text(pair[0])+' ')>=0&&codes.indexOf(pair[1])<0)codes.push(pair[1]);});
    if(!codes.length&&address){var location=' '+s150Text(address)+' ';rules.forEach(function(pair){if(location.indexOf(' '+s150Text(pair[0])+' ')>=0&&codes.indexOf(pair[1])<0)codes.push(pair[1]);});}
    if(rules.length)return {code:codes.length===1?codes[0]:'',branch:true,candidates:codes,reason:codes.length>1?'XML alıcısında birden fazla şube adayı var.':codes.length?'XML unvanı veya adresinden şube tanındı.':'Şube unvanı ve adresinden kesin belirlenemedi; cari kodunu tanıtın.'};
    var singles=s156Customers(company),code=singles[vkn]||'';
    return {code:code,known:!!code,branch:false,candidates:code?[code]:[],reason:code?'Kayıtlı tekil cari.':'Yeni cari; Logo cari kodunu girin.'};
  }
  function s151Expected(company,r){var m=s151Lookup(company,r.sourceVkn||r.vkn,s151Title(r),r.sourceAddress);return m.branch&&m.candidates.length===1?m.code:'';}
  function s151SameOwner(company,a,b){
    if(a.vkn!==b.vkn)return false;
    // User-confirmed shared Pusula account for Istanbul Memorial units.
    if(company==='PUSULA'&&a.vkn==='4810037012'&&a.arpCode==='120.01.145'&&b.arpCode==='120.01.145')return true;
    if(s102Identity(a)===s102Identity(b))return true;
    var ea=s151Expected(company,a),eb=s151Expected(company,b);
    if(ea&&eb&&ea===eb)return true;
    // A verified single customer account can have several service descriptions;
    // incidental differences in the XML recipient block do not make a new owner.
    // Never use this shortcut for identities with branch rules.
    if(company==='PUSULA'&&s150Text(s151Title(a))&&s150Text(s151Title(a))===s150Text(s151Title(b))){
      var la=s151Lookup(company,a.vkn,s151Title(a),a.sourceAddress),lb=s151Lookup(company,b.vkn,s151Title(b),b.sourceAddress);
      if(!la.branch&&!lb.branch&&la.known&&lb.known&&la.code===a.arpCode&&lb.code===b.arpCode)return true;
    }
    // Old report rows have no recipient block. Only the complete same title is reusable.
    return (!a.sourceRecipient||!b.sourceRecipient)&&s150Text(s151Title(a))===s150Text(s151Title(b));
  }
  function s151ReservedOwners(company,code){
    var singles=s156Customers(company),owners=[];
    Object.keys(singles).forEach(function(vkn){if(singles[vkn]===code)owners.push(vkn);});
    var rules=company==='PUSULA'?SALES_BRANCH_RULES.PUSULA:{};
    Object.keys(rules).forEach(function(vkn){if(rules[vkn].some(function(pair){return pair[1]===code;})&&owners.indexOf(vkn)<0)owners.push(vkn);});return owners;
  }
  function s151HardIssues(r,replacingMemory){
    var company=activeCompany,w=[];
    if(!s151CompanyKnown(company)||r.company&&r.company!==company)return ['FİRMA ÇELİŞKİSİ: Kayıt seçili firmaya ait değil.'];
    if(r.docNo&&!String(r.docNo).toUpperCase().startsWith(SALES_COMPANIES[company].prefix))w.push('FİRMA ÇELİŞKİSİ: Belge numarası seçili firmaya ait değil; bu firmaya eşleşme kaydedilemez.');
    if(r.sourceVkn&&r.sourceVkn!==r.vkn)w.push('CARİ ÇELİŞKİSİ: VKN, kaynak XML alıcısının VKN bilgisiyle farklı.');
    var expected=s151Expected(company,r),lookup=s151Lookup(company,r.sourceVkn||r.vkn,s151Title(r),r.sourceAddress);
    if(lookup.branch&&lookup.candidates.length>1)w.push('ŞUBE ÇELİŞKİSİ: XML unvanı veya adresinde birden fazla şube adayı var; satırı düzeltin.');
    if(expected&&r.arpCode&&expected!==r.arpCode)w.push('CARİ KODU ÇELİŞKİSİ: '+s151Title(r)+' için doğru kod '+expected+'; seçilen '+r.arpCode+'. Bu kod onaylanamaz.');
    if(lookup.known&&r.arpCode&&lookup.code!==r.arpCode)w.push('CARİ KODU ÇELİŞKİSİ: Bu VKN için kayıtlı cari kodu '+lookup.code+'; seçilen '+r.arpCode+'.');
    if(!r.arpCode)return w;
    var reserved=s151ReservedOwners(company,r.arpCode);
    if(reserved.length&&reserved.indexOf(r.vkn)<0)w.push('KOD ÇAKIŞMASI: '+r.arpCode+' bu firmada başka bir VKN’ye ait kayıtlı cari kodudur.');
    var rows=state.records.filter(function(x){return x!==r;}).concat(s102Memory.filter(function(x){return x.company===company;})).concat(state.history);
    var owners=rows.filter(function(x){
      if(x.arpCode!==r.arpCode||!x.vkn||x.company&&x.company!==company||s151SameOwner(company,r,x))return false;
      // An old, provably wrong mapping cannot reserve the real owner's code.
      var correct=s151Expected(company,x);return !correct||correct===x.arpCode;
    });
    if(owners.length){var other=owners[0];w.push('KOD ÇAKIŞMASI: '+r.arpCode+' aynı firmada başka cari/şube için de kullanılıyor: '+(s151Title(other)||other.vkn)+'. Yanlış eşleşmeyi hafızadan düzeltin.');}
    if(!replacingMemory&&s102Memory.some(function(x){return x.company===company&&s150MemoryIdentity(x)===s102Identity(r)&&x.arpCode!==r.arpCode;}))w.push('HAFIZA ÇELİŞKİSİ: Bu alıcı için farklı cari kodları kayıtlı. Eşleşme hafızasından doğru kodu kaydedin.');
    return Array.from(new Set(w));
  }
  function s151LoadUndo(){try{var data=JSON.parse(s153Storage.getItem('fc_sales_memory_undo_v1')||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{};}catch(e){return {};}}
  function s151Checkpoint(company,reason){
    if(!s151CompanyKnown(company))return;
    s151Undo[company]={reason:reason,branches:JSON.parse(JSON.stringify(s102Memory.filter(function(x){return x.company===company;}))),services:JSON.parse(JSON.stringify(s150Services.filter(function(x){return x.company===company;})))};
    try{s153Storage.setItem('fc_sales_memory_undo_v1',JSON.stringify(s151Undo));}catch(e){}
  }
  function s151Persist(){
    try{s153Storage.setItem(s102MemoryKey,JSON.stringify(s102Memory));s153Storage.setItem(s150ServiceKey,JSON.stringify(s150Services));s150Dirty=false;return true;}catch(e){showNotice('Değişiklik bu oturumda geçerli; tarayıcı kalıcı kaydedemedi. Eşleşme hafızasını yedekleyin.');return false;}
  }
  function s151SaveBranch(r){
    var identity=s102Identity(r),company=activeCompany;
    var item={company:company,identity:identity,vkn:r.vkn,unvan:r.unvan,arpCode:r.arpCode,sourceRecipient:r.sourceRecipient,pdfTitle:s151Title(r),verified:true,updatedAt:new Date().toISOString()};
    s102Memory=s102Memory.filter(function(x){return !(x.company===company&&s150MemoryIdentity(x)===identity);});s102Memory.push(item);
    // A service learned under the wrong customer code must be reviewed again.
    s150Services=s150Services.filter(function(x){return !(x.company===company&&x.identity===identity&&x.arpCode!==item.arpCode);});
    r.s102Confirmed=s102Signature(r);r.s102NeedsConfirmation=false;r.s102FromMemory=false;
    state.records.forEach(function(other){if(s102Identity(other)===identity){other.arpCode=item.arpCode;other.s102NeedsConfirmation=false;other.s102Confirmed='';s102Restore(other);}});
    return s151Persist();
  }
  function s151MemoryRows(){return s102Memory.filter(function(x){return x.company===activeCompany;});}
  function s151EditMemory(index,code){
    var entry=s151MemoryRows()[index];if(!entry)return false;
    var candidate=Object.assign({},entry,{arpCode:String(code||'').trim(),sourceVkn:entry.vkn});
    if(!/^120\.[0-9A-Za-z.]+$/.test(candidate.arpCode)){showNotice('Geçerli bir Logo cari kodu girin.');return false;}
    var hard=s151HardIssues(candidate,true);if(hard.length){showNotice(hard.join(' '));return false;}
    s151Checkpoint(activeCompany,'Hafızadaki cari kodu düzeltildi');var saved=s151SaveBranch(candidate);render();if(saved)showNotice('Hafızadaki kod düzeltildi. Bu alıcının çalışma listesindeki faturaları da güncellendi.');return true;
  }
  function s151ForgetMemory(index){
    var entry=s151MemoryRows()[index];if(!entry)return;
    var identity=s150MemoryIdentity(entry);s151Checkpoint(activeCompany,'Cari eşleşmesi unutuldu');
    s102Memory=s102Memory.filter(function(x){return !(x.company===activeCompany&&s150MemoryIdentity(x)===identity);});
    s150Services=s150Services.filter(function(x){return !(x.company===activeCompany&&x.identity===identity);});
    state.records.forEach(function(r){if(s102Identity(r)===identity){r.s102Confirmed='';r.s102FromMemory=false;r.s102NeedsConfirmation=false;r.arpCode=resolveArp(r.vkn,s151Title(r),'',r.docNo);r.s102Match=Object.assign({},s102LastMatch);}});
    var saved=s151Persist();render();if(saved)showNotice('Öğrenilen cari ve hizmet eşleşmeleri unutuldu. Yerleşik doğrulanmış cari kuralları kullanılmaya devam eder. Son değişikliği geri alabilirsiniz.');
  }
  function s151UndoMemory(){
    var previous=s151Undo[activeCompany];if(!previous||!Array.isArray(previous.branches)||!Array.isArray(previous.services))return;
    if(!previous.branches.every(function(x){return s102ValidMemory(x)&&x.company===activeCompany;})||!previous.services.every(function(x){return s150ValidService(x)&&x.company===activeCompany;})){showNotice('Geri alma kaydı geçersiz.');return;}
    var s155BeforeServices=s150Services.slice();
    s102Memory=s102Memory.filter(function(x){return x.company!==activeCompany;}).concat(previous.branches);s150Services=s150Services.filter(function(x){return x.company!==activeCompany;}).concat(previous.services);
    delete s151Undo[activeCompany];try{s153Storage.setItem('fc_sales_memory_undo_v1',JSON.stringify(s151Undo));}catch(e){}
    state.records.forEach(function(r){r.s102Confirmed='';r.s102FromMemory=false;r.s102NeedsConfirmation=false;s102Restore(r);});s155RefreshChangedServices(s155BeforeServices,s150Services);var saved=s151Persist();render();if(saved)showNotice('Bu firmanın son hafıza değişikliği geri alındı. Kod çelişkileri yine engellenir.');
  }
  function s151IssueType(message){
    var n=norm(message);
    if(/CAKISMA|CELISKI|BASKA.*VKN|BU BELGE.*FATURASI DEGIL/.test(n))return 'conflict';
    if(/MUKERRER/.test(n))return 'duplicate';
    if(/TOPLAM|TEVKIFAT|ADEDI|BIRIM FIYATI|KDV ORANI/.test(n))return 'amount';
    if(/ACIKLAMA|HIZMET KOD|HIZMET KART|MUHASEBE HESAB/.test(n))return 'description';
    if(/CARI|SUBE/.test(n))return 'customer';return 'missing';
  }
  function s151IssueLabels(){return {conflict:'Kod / Firma Çakışması',duplicate:'Mükerrer Belge',amount:'Tutar / Hesap Hatası',description:'Yeni / Farklı Açıklama',customer:'Yeni / Belirsiz Cari',missing:'Eksik / Okunamayan Bilgi'};}
  function s151IssueGroups(r){var groups={};(r.error?[r.error]:(r.warnings||[])).forEach(function(message){var type=s151IssueType(message);(groups[type]||(groups[type]=[])).push(message);});return groups;}
  function s151Badges(r){var labels=s151IssueLabels();return '<div class="s151-badges">'+Object.keys(s151IssueGroups(r)).map(function(type){return '<button type="button" class="s151-tag s151-'+type+' s152-jump" data-issue-jump="'+type+'" aria-label="'+labels[type]+' — Sorunlu Alana Git">'+labels[type]+'</button>';}).join('')+'</div>';}
  function s151WarningHtml(r){var labels=s151IssueLabels(),groups=s151IssueGroups(r);return Object.keys(groups).map(function(type){return '<div class="s151-warning s151-'+type+'" data-issue-section="'+type+'" tabindex="-1"><b>'+labels[type]+'</b><ul>'+groups[type].map(function(message){return '<li>'+htmlEsc(message)+'</li>';}).join('')+'</ul></div>';}).join('');}
  function s151CardClasses(r){return Object.keys(s151IssueGroups(r)).map(function(type){return 's151-has-'+type;}).join(' ');}
  function s155ServiceIdentity(x){
    var parts=[];try{parts=JSON.parse(x.identity);}catch(e){}
    if(!Array.isArray(parts))parts=[];
    return {vkn:String(x.vkn||parts[0]||''),unvan:String(x.unvan||parts[1]||''),sourceRecipient:String(x.sourceRecipient||parts[2]||'')};
  }
  function s155ServiceKey(x){return JSON.stringify([x.company,x.identity,x.arpCode,x.description]);}
  function s155ServiceItem(r,l){
    return {company:activeCompany,identity:s102Identity(r),vkn:r.vkn,unvan:s151Title(r)||r.unvan,sourceRecipient:r.sourceRecipient,arpCode:r.arpCode,description:s150Description(l.pdfDescription||l.sourceDescription),sourceDescription:l.pdfDescription||l.sourceDescription,code:l.code,masterDef:l.masterDef,lineDescription:s177Description(r,l),glCode:s150Gl(l),usePdfDescription:false,updatedAt:new Date().toISOString()};
  }
  function s155ServiceRows(search){
    search=s150Text(search||'');var rows=[];
    s150Services.forEach(function(x,index){
      if(x.company!==activeCompany||x.forgotten)return;
      var who=s155ServiceIdentity(x),text=[who.vkn,who.unvan,who.sourceRecipient,x.arpCode,x.sourceDescription,x.description,x.lineDescription,x.code,x.masterDef,x.glCode].join(' ');
      if(!search||s150Text(text).indexOf(search)>=0)rows.push({entry:x,index:index,who:who});
    });return rows;
  }
  function s155RefreshService(entry){
    if(entry.company!==activeCompany)return;
    state.records.forEach(function(r){
      if(r.arpCode!==entry.arpCode||s102Identity(r)!==entry.identity)return;
      r.lines.forEach(function(l){
        if(s150Description(l.pdfDescription||l.sourceDescription)!==entry.description)return;
        l.s150Edited=false;l.s150FromMemory=false;
        var matches=s150ServiceEntries(r,l);
        if(matches.length&&!matches.some(function(x){return x.forgotten;}))s150ApplyService(r,l);
        else{
          var rule=serviceForDescription(l.pdfDescription||l.sourceDescription);
          l.code=rule?rule.code:'';l.masterDef=rule?rule.def:'';l.glCode='';l.lineDescription=l.pdfDescription||l.sourceDescription;
        }
      });
    });
  }
  function s155RefreshChangedServices(before,after){
    var keys={};before.concat(after).forEach(function(x){if(x.company===activeCompany)keys[s155ServiceKey(x)]=x;});
    Object.keys(keys).forEach(function(key){
      var a=before.filter(function(x){return s155ServiceKey(x)===key;}),b=after.filter(function(x){return s155ServiceKey(x)===key;});
      if(JSON.stringify(a)!==JSON.stringify(b))s155RefreshService(keys[key]);
    });
  }
  function s155EditService(index,fields){
    var entry=s150Services[index];if(!entry||entry.company!==activeCompany||entry.forgotten||s102Busy)return false;
    var who=s155ServiceIdentity(entry),candidate=Object.assign({},entry);
    ['code','masterDef','lineDescription','glCode'].forEach(function(k){candidate[k]=String(fields[k]===undefined?entry[k]:fields[k]).trim();});candidate.code=candidate.code.toUpperCase();
    candidate.usePdfDescription=s150Description(candidate.lineDescription)===s150Description(candidate.sourceDescription);candidate.updatedAt=new Date().toISOString();
    candidate.lineDescription=s177Description(who,Object.assign({},candidate,{s150Edited:true}));candidate.usePdfDescription=false;
    if(!s150ValidService(candidate)||(s177University(who)&&!candidate.lineDescription)){showNotice('Hizmet kodunu, hizmet kartı açıklamasını ve muhasebe hesabını tamamlayın. İstanbul Medipol Üniversitesi için yalnızca şube adını girin.');return false;}
    var guard=Object.assign({},who,{company:activeCompany,sourceVkn:who.vkn,pdfTitle:who.unvan,arpCode:entry.arpCode});
    var problems=s151HardIssues(guard);if(problems.length){showNotice(problems.join(' '));return false;}
    s151Checkpoint(activeCompany,'Açıklama eşleşmesi düzeltildi');var key=s155ServiceKey(entry);
    s150Services=s150Services.filter(function(x){return s155ServiceKey(x)!==key;});s150Services.push(candidate);
    s155RefreshService(candidate);var saved=s151Persist();render();
    if(saved)showNotice('Bu PDF açıklamasının hafızası düzeltildi. Yüklü eşleşen satırlar da güncellendi; diğer açıklamalar ve tutarlar korundu.');return saved;
  }
  function s155ForgetService(index){
    var entry=s150Services[index];if(!entry||entry.company!==activeCompany||entry.forgotten||s102Busy)return false;
    s151Checkpoint(activeCompany,'Açıklama eşleşmesi unutuldu');var key=s155ServiceKey(entry),forgotten=Object.assign({},entry,{forgotten:true,updatedAt:new Date().toISOString()});
    // Keep a disabled marker so a built-in default cannot immediately relearn it.
    // The next explicit confirmation replaces this marker; it travels with the file.
    s150Services=s150Services.filter(function(x){return s155ServiceKey(x)!==key;});s150Services.push(forgotten);
    s155RefreshService(forgotten);var saved=s151Persist();render();if(saved)showNotice('Yalnızca bu açıklamanın eşleşmesi unutuldu. Cari kodu ve diğer açıklamalar korundu. İsterseniz Son Hafıza Değişikliğini Geri Al düğmesini kullanın.');return saved;
  }
  function s155KnownCustomers(search){
    var rows=[],single=s156Customers(activeCompany),services=s155ServiceRows('');
    Object.keys(single).forEach(function(vkn){
      var code=single[vkn],loaded=state.records.find(function(r){return r.vkn===vkn;}),learned=services.find(function(x){return x.who.vkn===vkn;}),title=loaded?s151Title(loaded):learned?learned.who.unvan:'Hazır Tanımlı Cari';
      if(s151MemoryRows().some(function(x){return x.vkn===vkn&&x.arpCode===code;}))return;
      if(!search&&!loaded&&!learned)return;
      if(search&&s150Text(vkn+' '+code+' '+title).indexOf(search)<0)return;
      rows.push({vkn:vkn,arpCode:code,title:title});
    });return rows;
  }
  function s151RenderMemory(){
    var panel=document.getElementById('s151MemoryPanel');if(!panel||!s151MemoryOpen)return;
    var search=s150Text((document.getElementById('s151MemorySearch')||{}).value||''),rows=s151MemoryRows(),services=s155ServiceRows(search),known=s155KnownCustomers(search),customerCount=0;
    document.getElementById('s151MemoryHeading').textContent=SALES_COMPANIES[activeCompany].label+' · Cari ve Açıklama Hafızası';
    document.getElementById('s151MemoryUndo').disabled=!s151Undo[activeCompany]||s102Busy;
    var customerHtml=rows.map(function(x,index){
      if(search&&s150Text(x.unvan+' '+x.vkn+' '+x.arpCode).indexOf(search)<0)return '';customerCount++;
      var problems=s151HardIssues(x),expected=s151Expected(activeCompany,x);
      return '<div class="s151-memory-row '+(problems.length?'s151-conflict':'')+'" data-memory-row="'+index+'"><div><b>'+htmlEsc(s151Title(x))+'</b><p>VKN: '+htmlEsc(x.vkn)+'</p><small>'+htmlEsc(x.sourceRecipient||'')+'</small>'+(expected?'<p>Kayıtlı şube kodu: '+htmlEsc(expected)+'</p>':'')+'</div><div><label>Cari Kodu <input data-memory-code value="'+htmlEsc(x.arpCode)+'"></label><button class="s79-btn" type="button" data-memory-action="save">Kodu Düzelt ve Kaydet</button><button class="s79-btn" type="button" data-memory-action="forget">Bu Cari Eşleşmesini Unut</button><p>'+htmlEsc(problems.join(' '))+'</p></div></div>';
    }).join('');
    customerHtml+=known.map(function(x){return '<div class="s151-memory-row s155-known"><div><b>'+htmlEsc(x.title)+'</b><p>VKN: '+htmlEsc(x.vkn)+'</p></div><div><b>Cari Kodu: '+htmlEsc(x.arpCode)+'</b><p>Hazır tanımlı cari kaydı. Öğrenilmiş satır açıklamaları aşağıda ayrı ayrı düzenlenir.</p></div></div>';}).join('');
    var serviceHtml=services.map(function(row){
      var x=row.entry,who=row.who;
      function field(key,label){return '<label>'+label+'<input data-service-field="'+key+'" value="'+htmlEsc(x[key]||'')+'"></label>';}
      return '<div class="s151-memory-row s155-service" data-service-memory-row="'+row.index+'"><div><b>'+htmlEsc(who.unvan||'Öğrenilmiş Alıcı')+'</b><p>VKN: '+htmlEsc(who.vkn)+' · Cari Kodu: '+htmlEsc(x.arpCode)+'</p><b>PDF’deki Açıklama</b><p class="s155-pdf-description">'+htmlEsc(x.sourceDescription||x.description)+'</p></div><div>'+field('lineDescription','Logo Satır Açıklaması')+field('code','Hizmet Kodu')+field('masterDef','Logo Hizmet Kartı Açıklaması')+field('glCode','Hizmet Muhasebe Hesabı')+'<button type="button" class="s79-btn" data-service-memory-action="save">Düzelt ve Kaydet</button><button type="button" class="s79-btn danger" data-service-memory-action="forget">Bu Açıklamayı Unut</button></div></div>';
    }).join('');
    document.getElementById('s151MemoryRows').innerHTML='<h4>Cari Kayıtları ('+(customerCount+known.length)+')</h4>'+(customerHtml||'<p>Bu aramada cari kodu kaydı bulunamadı.</p>')+'<h4>Öğrenilmiş Açıklamalar ('+services.length+')</h4>'+(serviceHtml||'<p>Bu aramada öğrenilmiş açıklama bulunamadı.</p>');
    document.getElementById('s151MigrationNote').textContent=activeCompany==='KIB'?s151MigrationMessage:'';
  }
  var s151Style=document.createElement('style');s151Style.textContent=
    '#page-satis .s151-conflict{--issue:#bb2929;--paper:#ffebeb}#page-satis .s151-customer,#page-satis .s151-new-customer{--issue:#936600;--paper:#fff5ce}#page-satis .s151-description{--issue:#b95c00;--paper:#fff0dc}#page-satis .s151-duplicate{--issue:#7736ac;--paper:#f3e9ff}#page-satis .s151-amount{--issue:#186b9e;--paper:#e7f3ff}#page-satis .s151-missing{--issue:#505965;--paper:#eef0f3}'+
    '#page-satis .s151-warning,#page-satis .s102-review.s151-conflict,#page-satis .s102-review.s151-new-customer{border:1px solid var(--issue);border-left:5px solid var(--issue);background:var(--paper);color:var(--issue);padding:12px;border-radius:8px;margin:10px 0;font-size:12px}#page-satis .s151-warning ul{margin:6px 0 0;padding-left:18px}#page-satis .s151-badges{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}#page-satis .s151-tag{font-size:11px;padding:5px 8px;background:var(--paper);color:var(--issue);border:1px solid var(--issue);border-radius:6px}'+
    '#page-satis .s151-has-conflict{border-left:5px solid #bb2929}#page-satis .s151-has-conflict [data-field="arpCode"],#page-satis .s151-has-conflict [data-field="vkn"]{background:#ffebeb;border-color:#bb2929}#page-satis .s151-has-duplicate [data-field="docNo"]{background:#f3e9ff;border-color:#7736ac}#page-satis .s151-has-amount [data-line-field="price"],#page-satis .s151-has-amount [data-line-field="quantity"]{background:#e7f3ff;border-color:#186b9e}'+
    '#page-satis .s150-description-issue .s90-issue input{background:#fff0dc;border-color:#b95c00;box-shadow:0 0 0 2px #b95c0020}'+
    '#page-satis .s151-memory-panel{padding:16px;background:#fff;border:1px solid #bbcbd8;border-radius:10px;margin:10px 0;width:100%;box-sizing:border-box}#page-satis .s151-memory-row{display:grid;grid-template-columns:1fr 1fr;gap:16px;border:1px solid #ccd6df;padding:12px;margin:8px 0;border-radius:8px;overflow-wrap:anywhere;font-size:12px}#page-satis .s151-memory-row.s151-conflict{background:var(--paper);border-color:var(--issue)}#page-satis .s151-memory-row input{display:block;padding:8px;margin:6px 0;border:1px solid #9faebb;border-radius:6px}#page-satis .s151-legend{flex-basis:100%;display:flex;flex-wrap:wrap;gap:6px}@media(max-width:700px){#page-satis .s151-memory-row{grid-template-columns:1fr}}';document.head.append(s151Style);
  var s151Manager=document.createElement('div');s151Manager.style.cssText='width:100%;flex-basis:100%;order:4';s151Manager.innerHTML='<button class="s79-btn" id="s151MemoryToggle" type="button">Eşleşme hafızasını yönet / düzelt</button><section class="s151-memory-panel" id="s151MemoryPanel" hidden><h3 id="s151MemoryHeading"></h3><p>Seçili firmanın cari kodları ve öğrenilmiş satır açıklamaları burada görünür. Açıklama düzeltmesi yalnızca aynı alıcı ve PDF açıklamasına uygulanır; tutarlar değişmez.</p><input id="s151MemorySearch" placeholder="Cari adı, VKN, kod veya açıklama ara" aria-label="Cari ve açıklama hafızasında ara"><button class="s79-btn" id="s151MemoryUndo" type="button">Son hafıza değişikliğini geri al</button><p id="s151MigrationNote" role="status"></p><div id="s151MemoryRows"></div></section>';
  document.getElementById('s79Drop').parentNode.insertBefore(s151Manager,document.getElementById('s79Drop'));
  document.getElementById('s151MemoryToggle').addEventListener('click',function(){s151MemoryOpen=!s151MemoryOpen;document.getElementById('s151MemoryPanel').hidden=!s151MemoryOpen;s151RenderMemory();});
  document.getElementById('s151MemorySearch').addEventListener('input',s151RenderMemory);
  document.getElementById('s151MemoryUndo').addEventListener('click',s151UndoMemory);
  document.getElementById('s151MemoryRows').addEventListener('click',function(e){var serviceButton=e.target.closest('[data-service-memory-action]');if(serviceButton){var serviceRow=serviceButton.closest('[data-service-memory-row]');if(!serviceRow)return;var serviceIndex=+serviceRow.dataset.serviceMemoryRow;if(serviceButton.dataset.serviceMemoryAction==='save'){var fields={};serviceRow.querySelectorAll('[data-service-field]').forEach(function(input){fields[input.dataset.serviceField]=input.value;});s155EditService(serviceIndex,fields);}else s155ForgetService(serviceIndex);return;}var button=e.target.closest('[data-memory-action]');if(!button)return;var row=button.closest('[data-memory-row]'),index=+row.dataset.memoryRow;if(button.dataset.memoryAction==='save')s151EditMemory(index,row.querySelector('[data-memory-code]').value);else s151ForgetMemory(index);});
  var s155Style=document.createElement('style');s155Style.textContent='#page-satis .s155-service input{width:100%;box-sizing:border-box}#page-satis .s155-service label{display:block;margin-bottom:10px}#page-satis .s155-service .s79-btn{margin:4px 6px 4px 0}#page-satis .s155-pdf-description{background:#f1f6fb;padding:10px;border-radius:6px}#page-satis .s155-known{background:#f3f8fc}#page-satis #s151MemorySearch{min-width:260px;padding:8px;border:1px solid #9faebb;border-radius:6px}';document.head.append(s155Style);
  function s152Counts(){
    var counts={};Object.keys(s151IssueLabels()).forEach(function(type){counts[type]=0;});
    state.records.forEach(function(r){if(r.status==='reading')return;Object.keys(s151IssueGroups(r)).forEach(function(type){if(counts[type]!==undefined)counts[type]++;});});return counts;
  }
  function s152Shown(){
    var shown=state.records.filter(function(r){return (!state.search||s156SearchMatches(r,state.search))&&(state.issueFilter?!!s151IssueGroups(r)[state.issueFilter]:state.filter==='all'||r.status===state.filter);}),order=document.getElementById('s148Sort').value;
    return shown.sort(function(a,b){if(order==='dateNo')return s102Compare(a,b);if(order==='document')return String(a.docNo).localeCompare(String(b.docNo),'en',{numeric:true,sensitivity:'base'})||s102Compare(a,b);var result=String(a.unvan||a.fileName||'').localeCompare(String(b.unvan||b.fileName||''),'tr',{sensitivity:'base',numeric:true});return (order==='nameDesc'?-result:result)||s102Compare(a,b);});
  }
  function s152RenderCounters(){
    if(!s151Legend)return;
    var counts=s152Counts(),labels=s151IssueLabels();
    Object.keys(labels).forEach(function(type){
      var button=document.getElementById('s152Issue-'+type);if(!button)return;
      button.disabled=s102Busy||counts[type]===0;button.classList.toggle('s152-lit',counts[type]>0);button.classList.toggle('s152-selected',state.issueFilter===type);
      button.setAttribute('aria-pressed',String(state.issueFilter===type));button.setAttribute('aria-label',labels[type]+': '+counts[type]+' Fatura');
      document.getElementById('s152Count-'+type).textContent=counts[type];
    });
    document.getElementById('s152Total').textContent=state.records.length;
    var clear=document.getElementById('s152ClearFilter');clear.hidden=!state.issueFilter;clear.disabled=s102Busy;
  }
  function s152ClearFilter(){state.issueFilter='';state.filter='all';render();}
  function s152SelectIssue(type){
    if(s102Busy||!Object.prototype.hasOwnProperty.call(s151IssueLabels(),type))return;
    if(state.issueFilter===type){s152ClearFilter();return;}
    if(!s152Counts()[type])return;
    if(s156Ready){state.search='';document.getElementById('s156Search').value='';document.getElementById('s151MemoryPanel').hidden=true;}state.issueFilter=type;state.filter='all';var first=s152Shown()[0];if(first)s152GoToIssue(first,type);else render();
  }
  function s152IssueTarget(r,type){
    var groups=s151IssueGroups(r),messages=norm((groups[type]||[]).join(' '));
    if(type==='conflict'){
      if(/FIRMA CELISKISI|BU BELGE.*FATURASI DEGIL/.test(messages))return '[data-field="docNo"]';
      if(/VKN, PDF/.test(messages))return '[data-field="vkn"]';
      if(/BIRDEN FAZLA SUBE/.test(messages))return '[data-issue-section="conflict"]';
      return '[data-field="arpCode"]';
    }
    if(type==='customer')return '[data-field="arpCode"]';
    if(type==='duplicate')return '[data-field="docNo"]';
    if(type==='description'){
      for(var i=0;i<r.lines.length;i++){
        var l=r.lines[i];if(!s150ServiceWarning(r,l))continue;
        var base='[data-line="'+i+'"] ';
        if(!String(l.pdfDescription||l.sourceDescription||'').trim())return '[data-issue-section="description"]';
        if(!l.code)return base+'[data-line-field="code"]';
        if(!String(l.masterDef||'').trim())return base+'[data-line-field="masterDef"]';
        if(!/^\d{3}(?:\.[0-9A-Za-z]+)+$/.test(s150Gl(l)))return base+'[data-line-field="glCode"]';
        return base+'.s150-line-review';
      }
    }
    if(type==='amount'){
      if(/TEVKIFAT/.test(messages))return '[data-issue-section="amount"]';
      for(var j=0;j<r.lines.length;j++){
        var line=r.lines[j],prefix='[data-line="'+j+'"] ';
        if(!(line.quantity>0))return prefix+'[data-line-field="quantity"]';
        if(!(line.price>0))return prefix+'[data-line-field="price"]';
        if(!(line.vat>=0))return '[data-issue-section="amount"]';
      }
      if(r.lines.length)return '[data-line="0"] [data-line-field="price"]';
    }
    if(type==='missing'&&r.status!=='error'){
      if(!/^\d{2}\.\d{2}\.\d{4}$/.test(r.date))return '[data-field="date"]';
      if(!r.docNo)return '[data-field="docNo"]';
      if(!r.unvan)return '[data-field="unvan"]';
      if(!r.vkn)return '[data-field="vkn"]';
    }
    return '[data-issue-section="'+type+'"]';
  }
  function s152GoToIssue(r,type){
    if(s102Busy||!s151IssueGroups(r)[type])return;
    r.open=true;if(type==='description'||type==='amount'){r.linesOpen=true;var selector=s152IssueTarget(r,type),match=selector.match(/data-line="(\d+)"/);var line=r.lines[match?+match[1]:0];if(line&&!line.s156Editing){line.s156Draft=s156LineValues(line);line.s156Editing=true;}}else if(!r.s156Editing){r.s156Draft=s156RecordValues(r);r.s156Editing=true;}
    if(activeCompany==='PUSULA'&&s152IssueTarget(r,type)==='[data-field="vkn"]')r.linesOpen=true;
    var company=activeCompany;render();
    requestAnimationFrame(function(){
      if(activeCompany!==company||state.records.indexOf(r)<0)return;
      var card=Array.prototype.find.call(document.querySelectorAll('#s79List .s79-card'),function(el){return el.dataset.id===r.id;});if(!card)return;
      var target=card.querySelector(s152IssueTarget(r,type))||card.querySelector('[data-issue-section="'+type+'"]');if(!target)return;
      document.querySelectorAll('#s79List .s152-target').forEach(function(el){el.classList.remove('s152-target');delete el.dataset.issueFocus;});
      target.classList.add('s152-target');target.dataset.issueFocus=type;
      if(!/^(INPUT|BUTTON|SELECT|TEXTAREA)$/.test(target.tagName))target.setAttribute('tabindex','-1');
      var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.focus({preventScroll:true});target.scrollIntoView({behavior:reduced?'auto':'smooth',block:'center'});
      setTimeout(function(){target.classList.remove('s152-target');delete target.dataset.issueFocus;},2400);
    });
  }
  var s151Legend=document.createElement('div');s151Legend.className='s151-legend s152-toolbar';s151Legend.setAttribute('aria-label','Fatura Sorun Filtreleri');
  s151Legend.innerHTML='<div class="s152-issue-buttons">'+Object.keys(s151IssueLabels()).map(function(type){return '<button type="button" id="s152Issue-'+type+'" class="s151-tag s151-'+type+' s152-issue-button" data-issue-filter="'+type+'" aria-controls="s79List" aria-pressed="false" disabled><span class="s152-light" aria-hidden="true"></span><span>'+s151IssueLabels()[type]+' (<b id="s152Count-'+type+'">0</b>)</span></button>';}).join('')+'</div><div class="s152-total"><span>Toplam Kesilen Fatura</span><output id="s152Total" aria-live="polite" aria-atomic="true" aria-label="Toplam Kesilen Fatura">0</output></div><button type="button" class="s79-btn s152-clear" id="s152ClearFilter" hidden>Tüm Faturaları Göster</button>';
  s150Tools.appendChild(s151Legend);
  s151Legend.addEventListener('click',function(e){var button=e.target.closest('[data-issue-filter]');if(button&&!button.disabled)s152SelectIssue(button.dataset.issueFilter);});
  document.getElementById('s152ClearFilter').addEventListener('click',s152ClearFilter);
  var s152Style=document.createElement('style');s152Style.textContent=
    '#page-satis .s152-toolbar{align-items:center;gap:12px}#page-satis .s152-issue-buttons{display:flex;flex:1 1 640px;flex-wrap:wrap;gap:7px}#page-satis .s152-issue-button{display:inline-flex;align-items:center;gap:7px;min-height:38px;font-family:inherit;font-size:11px;font-weight:600;text-align:left;cursor:pointer;transition:box-shadow .2s}#page-satis .s152-issue-button:disabled{opacity:.5;cursor:default}#page-satis .s152-selected{outline:2px solid var(--issue);outline-offset:2px}#page-satis .s152-light{flex:none;display:inline-block;width:9px;height:9px;border-radius:50%;background:currentColor;opacity:.35}#page-satis .s152-lit .s152-light{animation:s152Pulse 1.8s ease-in-out infinite}'+
    '@keyframes s152Pulse{0%,100%{opacity:1;box-shadow:0 0 8px 2px currentColor}50%{opacity:.4;box-shadow:0 0 0 0 transparent}}'+
    '#page-satis .s152-total{margin-left:auto;display:flex;gap:14px;align-items:center;padding:10px 14px;border:1px solid #b7cbdc;border-radius:9px;background:#edf5fc;color:#17324f;white-space:nowrap}#page-satis .s152-total span{font-size:12px;font-weight:700;text-transform:none}#page-satis .s152-total output{font-size:25px;font-weight:800}#page-satis .s152-clear{flex-basis:100%}#page-satis .s152-clear[hidden]{display:none}#page-satis .s152-jump{cursor:pointer;font-family:inherit;text-align:left}#page-satis .s152-jump:focus-visible,#page-satis .s152-issue-button:focus-visible{outline:3px solid var(--issue);outline-offset:3px}'+
    '#page-satis [data-issue-focus="conflict"]{--s152-ring:#bb2929}#page-satis [data-issue-focus="duplicate"]{--s152-ring:#7736ac}#page-satis [data-issue-focus="amount"]{--s152-ring:#186b9e}#page-satis [data-issue-focus="description"]{--s152-ring:#b95c00}#page-satis [data-issue-focus="customer"]{--s152-ring:#936600}#page-satis [data-issue-focus="missing"]{--s152-ring:#505965}#page-satis .s152-target{outline:3px solid var(--s152-ring);outline-offset:4px;scroll-margin:100px 0}'+
    '@media(max-width:700px){#page-satis .s152-total{margin-left:0;flex-basis:100%;justify-content:space-between}#page-satis .s152-issue-buttons{flex-basis:100%}}@media(prefers-reduced-motion:reduce){#page-satis .s152-lit .s152-light{animation:none;opacity:1;box-shadow:0 0 5px 1px currentColor}#page-satis .s152-issue-button{transition:none}}';document.head.append(s152Style);
  s152RenderCounters();

  // Portable copies keep their own browser storage: reopening an older copy cannot
  // overwrite another workspace, and local edits take precedence over its seed.
  function s153ReadSeed(){
    try{
      var node=document.getElementById('fc153PortableData'),x=node&&JSON.parse(node.textContent||'null');
      if(!x||x.format!=='fc-portable-sales-v1'||!/^fc153-[a-zA-Z0-9-]+$/.test(x.id)||!x.values||typeof x.values!=='object')return null;
      const values={};for(const [key,value] of Object.entries(x.values)){const filtered=window.SWWorkspace.filterCompanyValue(key,value);if(filtered!==null)values[key]=filtered;}x.values=values;
      return x;
    }catch(e){return null;}
  }
  function s153MakeStorage(seed){
    var session={};
    return {
      getItem:function(key){
        if(Object.prototype.hasOwnProperty.call(session,key))return session[key];
        try{var local=window.SWWorkspace.storage.getItem(seed?'fc153:'+seed.id+':'+key:key);if(local!==null)return local;}catch(e){}
        return seed&&typeof seed.values[key]==='string'?seed.values[key]:null;
      },
      setItem:function(key,value){
        session[key]=String(value);
        window.SWWorkspace.storage.setItem(seed?'fc153:'+seed.id+':'+key:key,String(value));
      }
    };
  }
  function s153Snapshot(){
    var values={};
    values.efatura_monthly_v1=efMonthly.serialize();
    values[s102MemoryKey]=JSON.stringify(s102Memory);
    values[s150ServiceKey]=JSON.stringify(s150Services);
    values.fc_sales_memory_undo_v1=JSON.stringify(s151Undo);
    Object.keys(HISTORY_KEYS).forEach(function(c){values[HISTORY_KEYS[c]]=JSON.stringify(companyStates[c].history);});
    return {format:'fc-portable-sales-v1',workspace:{companyId:window.SWWorkspace.companyId},id:'fc153-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),createdAt:new Date().toISOString(),values:values};
  }
  function s153Json(value){return JSON.stringify(value).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');}
  var s153TemplatePromise=null;
  function s153LoadTemplate(){
    var node=document.getElementById('fc153PortableTemplate');
    if(!node)return Promise.reject(new Error('Taşınabilir kopya şablonu bulunamadı.'));
    if(node.textContent){try{return Promise.resolve(JSON.parse(node.textContent));}catch(e){return Promise.reject(e);}}
    var templateUrl=node.getAttribute('data-src');
    if(!templateUrl)return Promise.reject(new Error('Taşınabilir kopya şablonu bulunamadı.'));
    if(!s153TemplatePromise)s153TemplatePromise=fetch(templateUrl,{credentials:'same-origin',cache:'force-cache'}).then(function(response){
      if(!response.ok)throw new Error('Taşınabilir kopya şablonu indirilemedi.');
      return response.text();
    }).then(function(text){return JSON.parse(text);}).catch(function(error){s153TemplatePromise=null;throw error;});
    return s153TemplatePromise;
  }
  async function s153BuildPortable(snapshot){
    var template=await s153LoadTemplate(),source=template;
    ['sfOcrCoreData','sfOcrLangData','sfOcrLangDataEng'].forEach(function(id){
      var data=document.getElementById(id);if(!data||!data.textContent)throw new Error('PDF okuma bileşeni eksik: '+id);
      source=source.replace('<!--FC153_BINARY_'+id+'-->',function(){return data.textContent;});
    });
    // Split closing tags so this function remains safe inside an HTML script.
    var additions='<script type="application/json" id="fc153PortableTemplate">'+s153Json(template)+'</scr'+'ipt>'+
      '<script type="application/json" id="fc153PortableData">'+s153Json(snapshot)+'</scr'+'ipt>';
    return source.replace('<!--FC153_PORTABLE_DATA-->',function(){return additions;});
  }
  async function s153DownloadPortable(){
    if(s102Busy){showNotice('PDF okuma tamamlandığında ayarlı kopyayı kaydedebilirsiniz.');return;}
    try{
      var snapshot=s153Snapshot(),source=await s153BuildPortable(snapshot);
      var url=URL.createObjectURL(new Blob([source],{type:'text/html;charset=utf-8'})),a=document.createElement('a');
      a.href=url;a.download='Soyturk_Works_Ayarlarimla_'+snapshot.createdAt.slice(0,10)+'.html';a.click();
      setTimeout(function(){URL.revokeObjectURL(url);},3000);
      showNotice('Ayarlarınızla tek HTML dosyası indirildi. Outlook ile bu yeni dosyayı gönderin; iş yerinde doğrudan açın. Cari, hizmet açıklaması ve rapor geçmişi içindedir. Açık PDF çalışma listesi dahil değildir.');
    }catch(e){showNotice('Ayarlı kopya oluşturulamadı: '+e.message);}
  }
  var s153PortableButton=document.createElement('button');s153PortableButton.type='button';s153PortableButton.className='s79-btn';s153PortableButton.id='s153Portable';s153PortableButton.textContent='Ayarlarımla Birlikte Kaydet / Gönder';s153PortableButton.addEventListener('click',s153DownloadPortable);s150Tools.insertBefore(s153PortableButton,s150Tools.firstChild);
  var s153PortableHelp=document.createElement('div');s153PortableHelp.style.cssText='flex-basis:100%;font-size:12px;color:#425a72;line-height:1.5';s153PortableHelp.textContent='Başka bilgisayarda devam etmek için ayarlı kopyayı indirin ve o dosyayı gönderin. Doğrulanmış Pusula eşleşmeleri otomatik açılır; diğer firmaların Logo kuralları ayrı tanımlanır.';s150Tools.appendChild(s153PortableHelp);

  if(s151MigrationMessage)showNotice(s151MigrationMessage);

  var s102Style=document.createElement('style');s102Style.textContent='#page-satis .s102-review{padding:12px;margin:12px 0;background:#f5f7f1;border:1px solid #c9d5c2;border-radius:8px;font-size:12px;overflow-wrap:anywhere}#page-satis .s102-review p{margin:7px 0}#page-satis .s102-memory{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:12px 0;font-size:11px;color:#5c6b58}';document.head.append(s102Style);
  var s149Style=document.createElement('style');s149Style.textContent='#page-satis .s149-attention{border:2px solid #d69b20;background:#fff8df;color:#44360e}#page-satis .s149-attention>b{display:block;font-size:14px}';document.head.append(s149Style);

  function s156Defs(company){return company==='PUSULA'?SERVICE_DEFS:{};}
  function s156ServiceGL(company){return {};}
  function s156DefaultGL(company){return company==='PUSULA'?'600.01.001':'';}
  function s156Customers(company){return company==='PUSULA'?CUSTOMER_BY_VKN:{};}
  function s156Docs(company){return company==='PUSULA'?KNOWN_DOC_ARP:{};}
  function s156Profile(company){return company==='PUSULA'?'PUSULA':null;}
  function s156ValidateCompany(c){return !!(c&&/^[A-Z][A-Z0-9_]{1,29}$/.test(c.id)&&c.id!=='PUSULA'&&c.id!=='KIB'&&typeof c.label==='string'&&c.label.trim()&&/^[A-Z]{3}$/.test(c.prefix)&&['PUSULA','KIB'].indexOf(c.xmlProfile)>=0&&c.customers&&typeof c.customers==='object'&&Object.keys(c.customers).every(function(vkn){return /^\d{10,11}$/.test(vkn)&&/^120\.[0-9A-Za-z.]+$/.test(c.customers[vkn]);})&&c.serviceDefs&&c.serviceGL&&Array.isArray(c.serviceRules)&&c.serviceRules.every(function(r){return r&&typeof r.phrase==='string'&&typeof r.code==='string'&&!!c.serviceDefs[r.code]&&/^\d{3}(?:\.[0-9A-Za-z]+)+$/.test(c.serviceGL[r.code]||c.defaultServiceGL||'');}));}
  function s156LoadCompanies(){var result={};try{var parsed=JSON.parse(s153Storage.getItem('fc_sales_companies_v156')||'{}');Object.keys(parsed).forEach(function(key){var c=parsed[key];if(key===c.id&&s156ValidateCompany(c)){result[key]=c;SALES_COMPANIES[key]={label:c.label,prefix:c.prefix};SALES_BRANCH_RULES[key]=c.branches||{};}});}catch(e){}return result;}
  function s156RegisterCompany(config){
    if(!window.SWWorkspace.allows(config?.id))return false;
    if(!s156ValidateCompany(config)||Object.keys(SALES_COMPANIES).some(function(key){return key!==config.id&&SALES_COMPANIES[key].prefix===config.prefix;}))return false;
    var c=s156Clone(config);s156ExtraCompanies[c.id]=c;SALES_COMPANIES[c.id]={label:c.label,prefix:c.prefix};SALES_BRANCH_RULES[c.id]=c.branches||{};HISTORY_KEYS[c.id]='fc_sales_history_'+c.id.toLowerCase()+'_v1';if(!companyStates[c.id])companyStates[c.id]=emptyState(c.id);
    s153Storage.setItem('fc_sales_companies_v156',JSON.stringify(s156ExtraCompanies));if(s156Ready){s156RenderCompanyButtons();s156Persist();}return true;
  }
  function s156RenderCompanyButtons(){
    var box=document.querySelector('#page-satis .s79-company');if(!box)return;
    box.innerHTML=Object.keys(SALES_COMPANIES).map(function(c){return '<button type="button" class="'+(c===activeCompany?'active':'')+'" data-sales-company="'+c+'">'+htmlEsc(SALES_COMPANIES[c].label)+'<small>'+(c===activeCompany?'AKTİF':'')+'</small></button>';}).join('');
    box.querySelectorAll('[data-sales-company]').forEach(function(button){button.addEventListener('click',function(){switchSalesCompany(button.dataset.salesCompany);});});
  }

  // One editing/search/save UI for every registered seller.
  var s156MemoryEdits={},s156MemoryUndo={},s156PersistTimer=null,s156SavedStamp='',s156Ready=false;
  function s156Clone(x){return JSON.parse(JSON.stringify(x));}
  function s156LineValues(l){var x={};['code','masterDef','lineDescription','glCode','quantity','price','vat','withholdingRate','unit'].forEach(function(k){x[k]=k==='withholdingRate'?(l[k]||0):k==='glCode'?s150Gl(l):l[k];});return x;}
  function s156RecordValues(r){var x={};['date','docNo','unvan','vkn','arpCode'].forEach(function(k){x[k]=r[k];});return x;}
  function s156HasDraft(r){return !!r.s156Changed||r.lines.some(function(l){return !!l.s156Changed;});}
  function s156Actions(kind,editing,undo){return '<div class="s156-row-actions"><button type="button" class="s79-btn" data-action="s156-'+kind+'-edit"'+(editing?' disabled':'')+'>Düzelt</button><button type="button" class="s79-btn s156-row-save" data-action="s156-'+kind+'-save"'+(!editing?' disabled':'')+'>Kaydet</button><button type="button" class="s79-btn" data-action="s156-'+kind+'-undo"'+(!editing&&!undo?' disabled':'')+'>Geri Al</button></div>';}
  function s156StartEdit(r,index){var x=index===null?r:r.lines[index];if(!x)return;if(!x.s156Editing){x.s156Draft=index===null?s156RecordValues(r):s156LineValues(x);if(index!==null)x.s156Draft.lineDescription=s177Description(r,x);x.s156Editing=true;x.s156Changed=false;}render();}
  function s156Related(entry){return s150Services.filter(function(x){return s155ServiceKey(x)===s155ServiceKey(entry);});}
  function s156SaveLine(r,index){
    var l=r.lines[index];if(!l||!l.s156Editing||s102Busy)return false;
    var draft=Object.assign({},s156LineValues(l),l.s156Draft||{}),trial=Object.assign({},l,draft),entry=s155ServiceItem(r,trial);
    trial.s150Edited=true;draft.lineDescription=s177Description(r,trial);entry.lineDescription=draft.lineDescription;
    if(!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(draft.code||'')||!String(draft.masterDef||'').trim()||!/^\d{3}(?:\.[0-9A-Za-z]+)+$/.test(draft.glCode||'')||(s177University(r)&&!draft.lineDescription)||!(draft.quantity>0)||!(draft.price>0)||!(draft.vat>=0&&draft.vat<=100)||!(draft.withholdingRate>=0&&draft.withholdingRate<=100)){showNotice('Satırdaki eksik veya geçersiz alanları düzeltin.');return false;}
    var canRemember=activeCompany!=='PUSULA'&&!s102Warnings(r).length&&s150ValidService(entry),undo={values:s156LineValues(l),services:canRemember?s156Clone(s156Related(entry)):[]};
    Object.assign(l,draft);l.s150Edited=true;
    if(canRemember)s150RememberService(r,l);
    l.s156Undo=undo;l.s156Editing=false;l.s156Changed=false;delete l.s156Draft;
    state.records.forEach(function(other){other.lines.forEach(function(line){if(line!==l)s150ApplyService(other,line);});});
    s151Persist();render();showNotice(canRemember?'Satır ve hizmet eşleşmesi hafızaya kaydedildi.':'Satır kaydedildi. Cari kodunu kaydedince hizmet eşleşmesini de hatırlatabilirsin.');return true;
  }
  function s156UndoLine(r,index){
    var l=r.lines[index];if(!l||s102Busy)return;
    if(l.s156Editing){delete l.s156Draft;l.s156Editing=false;l.s156Changed=false;render();return;}
    var undo=l.s156Undo;if(!undo)return;
    if(activeCompany==='PUSULA'){Object.assign(l,undo.values);l.s150Edited=true;delete l.s156Undo;render();return;}
    var entry=s155ServiceItem(r,l),key=s155ServiceKey(entry);
    s150Services=s150Services.filter(function(x){return s155ServiceKey(x)!==key;}).concat(s156Clone(undo.services));
    s155RefreshService(entry);Object.assign(l,undo.values);l.s150Edited=true;delete l.s156Undo;
    if(!undo.services.length&&s150ValidService(entry)){s150Services.push(Object.assign({},entry,{forgotten:true}));}
    s151Persist();render();showNotice('Son satır işlemi geri alındı.');
  }
  function s156SaveRecord(r){
    if(!r.s156Editing||s102Busy)return false;
    var candidate=Object.assign({},r,r.s156Draft||{}),problems=s151HardIssues(candidate,true);
    if(!candidate.unvan||!/^\d{10,11}$/.test(candidate.vkn)||!/^120\.[0-9A-Za-z.]+$/.test(candidate.arpCode)||!/^\d{2}\.\d{2}\.\d{4}$/.test(candidate.date)||!candidate.docNo){showNotice('Cari ve belge bilgilerini tamamlayın.');return false;}
    if(problems.length){showNotice(problems[0]);return false;}
    var identity=s102Identity(r),undo={values:s156RecordValues(r),identity:identity,branches:s156Clone(s102Memory.filter(function(x){return x.company===activeCompany&&s150MemoryIdentity(x)===identity;})),services:s156Clone(s150Services.filter(function(x){return x.company===activeCompany&&x.identity===identity;}))};
    Object.assign(r,s156RecordValues(candidate));r.s102Confirmed='';s102Confirm(r);
    if(s102Warnings(r).length)return false;
    r.lines.forEach(function(line){if(line.s150Edited)s150RememberService(r,line);});
    r.s156Undo=undo;r.s156Editing=false;r.s156Changed=false;delete r.s156Draft;render();showNotice('Kaydedildi.');return true;
  }
  function s156UndoRecord(r){
    if(s102Busy)return;
    if(r.s156Editing){delete r.s156Draft;r.s156Editing=false;r.s156Changed=false;render();return;}
    var undo=r.s156Undo;if(!undo)return;var identity=s102Identity(r),before=s150Services.slice();
    s102Memory=s102Memory.filter(function(x){return !(x.company===activeCompany&&s150MemoryIdentity(x)===identity);}).concat(s156Clone(undo.branches));
    s150Services=s150Services.filter(function(x){return !(x.company===activeCompany&&x.identity===identity);}).concat(s156Clone(undo.services));
    Object.assign(r,undo.values);r.s102Confirmed='';r.s102NeedsConfirmation=false;s102Restore(r);delete r.s156Undo;
    state.records.forEach(function(other){if(other!==r&&s102Identity(other)===identity){other.arpCode=r.arpCode;other.unvan=r.unvan;other.s102Confirmed='';other.s102NeedsConfirmation=false;s102Restore(other);}});
    s155RefreshChangedServices(before,s150Services);s151Persist();render();showNotice('Son cari işlemi geri alındı.');
  }
  function s156DraftChange(e){
    var card=e.target.closest('.s79-card');if(!card)return;var r=state.records.find(function(x){return x.id===card.dataset.id;});if(!r)return;
    var key=e.target.dataset.field,lineKey=e.target.dataset.lineField,x;
    if(key&&r.s156Editing){x=r;x.s156Draft[key]=e.target.value.trim();}
    else if(lineKey&&lineKey!=='sourceDescription'){
      var box=e.target.closest('[data-line]');if(!box)return;x=r.lines[+box.dataset.line];if(!x||!x.s156Editing)return;
      x.s156Draft[lineKey]=['quantity','price','vat','withholdingRate'].indexOf(lineKey)>=0?num(e.target.value):e.target.value.trim();
      if(lineKey==='code'){var code=String(x.s156Draft.code).toUpperCase();x.s156Draft.code=code;x.s156Draft.masterDef=s156Defs(activeCompany)[code]||'';x.s156Draft.glCode=s156ServiceGL(activeCompany)[code]||s156DefaultGL(activeCompany);['masterDef','glCode'].forEach(function(k){var input=box.querySelector('[data-line-field="'+k+'"]');if(input)input.value=x.s156Draft[k];});}
      if(activeCompany==='PUSULA'&&(lineKey==='masterDef'||lineKey==='code')){var summary=card.querySelector('[data-s185-master="'+box.dataset.line+'"]');if(summary){var value=String(x.s156Draft.masterDef||'').trim();summary.textContent=value||'Eksik';summary.parentElement.classList.toggle('s185-missing',!value);}}
    }
    if(x){x.s156Changed=true;s156QueuePersist();var save=document.getElementById('s156SaveAll');if(save)save.classList.add('s156-unsaved');}
  }
  document.getElementById('s79List').addEventListener('focusin',function(e){
    var field=e.target.dataset?.field,lineField=e.target.dataset?.lineField;
    if(!field&&(!lineField||lineField==='sourceDescription'))return;
    var card=e.target.closest('.s79-card'),r=card&&state.records.find(function(x){return x.id===card.dataset.id;});if(!r)return;
    var box=lineField&&e.target.closest('[data-line]'),index=box?Number(box.dataset.line):null,target=index===null?r:r.lines[index];
    if(!target||target.s156Editing)return;
    s156StartEdit(r,index);
    var renewed=document.querySelector('#s79List .s79-card[data-id="'+r.id+'"]'+(index===null?'':' [data-line="'+index+'"]'));
    var input=renewed&&renewed.querySelector(field?'[data-field="'+field+'"]':'[data-line-field="'+lineField+'"]');
    if(input){input.focus();input.select();}
  });
  function s156RowClick(e,r,action){
    var name=action.dataset.action;if(name.indexOf('s156-')!==0)return false;
    var box=action.closest('[data-line]'),index=box?+box.dataset.line:null;
    if(name==='s156-memory-save'){s180SaveMemory(r,index);return true;}else if(name==='s156-memory-undo'){s180UndoMemory(r,index);return true;}
    if(name==='s156-line-edit')s156StartEdit(r,index);else if(name==='s156-line-save')s156SaveLine(r,index);else if(name==='s156-line-undo')s156UndoLine(r,index);
    else if(name==='s156-record-edit')s156StartEdit(r,null);else if(name==='s156-record-save')s156SaveRecord(r);else if(name==='s156-record-undo')s156UndoRecord(r);return true;
  }
  function s156SearchMatches(r,query){return s150Text([r.unvan,r.vkn,r.arpCode,r.docNo,r.sourceRecipient].concat(r.lines.map(function(l){return [l.sourceDescription,l.lineDescription,l.code,l.masterDef].join(' ');})).join(' ')).indexOf(s150Text(query))>=0;}
  function s156Search(query){
    state.search=String(query||'').trim();state.issueFilter='';state.filter='all';document.getElementById('s156Search').value=state.search;
    s151MemoryOpen=!!state.search;document.getElementById('s151MemoryPanel').hidden=!s151MemoryOpen;document.getElementById('s151MemorySearch').value=state.search;
    var first=state.records.find(function(r){return s156SearchMatches(r,state.search);});if(first&&state.search){first.open=true;first.linesOpen=true;}render();
  }
  function s156MemoryMarkup(search){
    var html='',services=s155ServiceRows(search),branches=s151MemoryRows();
    s155KnownCustomers(search).forEach(function(x){html+='<div class="s156-known-result"><b>'+htmlEsc(x.title)+'</b><span>'+htmlEsc(x.vkn)+' · '+htmlEsc(x.arpCode)+'</span></div>';});
    branches.forEach(function(x,index){if(s150Text(x.unvan+' '+x.vkn+' '+x.arpCode).indexOf(s150Text(search))<0)return;
      var key='c:'+activeCompany+':'+s150MemoryIdentity(x),edit=!!s156MemoryEdits[key];
      html+='<div class="s156-memory-result" data-s156-kind="customer" data-s156-index="'+index+'" data-s156-key="'+encodeURIComponent(key)+'"><b>'+htmlEsc(x.unvan)+'</b><span>'+htmlEsc(x.vkn)+'</span><div class="s156-memory-fields"><label>Cari Adı / Unvan<input data-s156-value="unvan" value="'+htmlEsc(x.unvan)+'"'+(edit?'':' readonly')+'></label><label>VKN<input data-s156-value="vkn" value="'+htmlEsc(x.vkn)+'"'+(edit?'':' readonly')+'></label><label>Cari Kodu<input data-s156-value="arpCode" value="'+htmlEsc(x.arpCode)+'"'+(edit?'':' readonly')+'></label></div>'+s156MemoryButtons(edit,!!s156MemoryUndo[key])+'</div>';
    });
    services.forEach(function(row){var x=row.entry,key='s:'+s155ServiceKey(x),edit=!!s156MemoryEdits[key];
      html+='<div class="s156-memory-result" data-s156-kind="service" data-s156-index="'+row.index+'" data-s156-key="'+encodeURIComponent(key)+'"><div><b>'+htmlEsc(row.who.unvan)+'</b><span>'+htmlEsc(row.who.vkn)+' · '+htmlEsc(x.arpCode)+'</span><small>PDF: '+htmlEsc(x.sourceDescription||x.description)+'</small></div><div class="s156-memory-fields">';
      [['lineDescription','Logo Satır Açıklaması'],['code','Hizmet Kodu'],['masterDef','Hizmet Açıklaması'],['glCode','Muhasebe Hesabı']].forEach(function(pair){html+='<label>'+pair[1]+'<input data-s156-value="'+pair[0]+'" value="'+htmlEsc(x[pair[0]]||'')+'"'+(edit?'':' readonly')+'></label>';});
      html+='</div>'+s156MemoryButtons(edit,!!s156MemoryUndo[key])+'</div>';
    });return html||'<div class="s156-no-memory">Kayıtlı eşleşme bulunamadı.</div>';
  }
  function s156MemoryButtons(edit,undo){return '<div class="s156-row-actions"><button type="button" class="s79-btn" data-s156-memory="edit"'+(edit?' disabled':'')+'>Düzelt</button><button type="button" class="s79-btn s156-row-save" data-s156-memory="save"'+(!edit?' disabled':'')+'>Kaydet</button><button type="button" class="s79-btn" data-s156-memory="undo"'+(!edit&&!undo?' disabled':'')+'>Geri Al</button></div>';}
  function s156EditCustomer(index,fields){
    var entry=s151MemoryRows()[index];if(!entry||s102Busy)return false;
    var candidate=Object.assign({},entry,{unvan:String(fields.unvan===undefined?entry.unvan:fields.unvan).trim(),vkn:String(fields.vkn===undefined?entry.vkn:fields.vkn).trim(),arpCode:String(fields.arpCode===undefined?entry.arpCode:fields.arpCode).trim(),sourceVkn:entry.vkn,pdfTitle:s151Title(entry)});
    if(!candidate.unvan||!/^\d{10,11}$/.test(candidate.vkn)||!/^120\.[0-9A-Za-z.]+$/.test(candidate.arpCode)){showNotice('Cari bilgilerini tamamlayın.');return false;}
    var problems=s151HardIssues(candidate,true);if(problems.length){showNotice(problems[0]);return false;}
    s151Checkpoint(activeCompany,'Cari bilgileri düzeltildi');var saved=s151SaveBranch(candidate);render();return saved;
  }
  function s156MemoryClick(e){
    var button=e.target.closest('[data-s156-memory]');if(!button||s102Busy)return;var row=button.closest('[data-s156-key]');if(!row)return;
    var key=decodeURIComponent(row.dataset.s156Key),index=+row.dataset.s156Index,kind=row.dataset.s156Kind,action=button.dataset.s156Memory;
    if(action==='edit'){s156MemoryEdits[key]=true;s151RenderMemory();return;}
    if(action==='save'){
      var fields={};row.querySelectorAll('[data-s156-value]').forEach(function(input){fields[input.dataset.s156Value]=input.value;});
      var entry=kind==='service'?s150Services[index]:s151MemoryRows()[index];if(!entry)return;
      var before=kind==='service'?s156Clone(s156Related(entry)):s156Clone(s102Memory.filter(function(x){return x.company===activeCompany&&s150MemoryIdentity(x)===s150MemoryIdentity(entry);}));
      var serviceBefore=s156Clone(s150Services.filter(function(x){return x.company===activeCompany&&x.identity===(kind==='service'?entry.identity:s150MemoryIdentity(entry));}));
      var ok=kind==='service'?s155EditService(index,fields):s156EditCustomer(index,fields);
      if(ok){s156MemoryUndo[key]={kind:kind,entry:s156Clone(entry),before:before,services:serviceBefore};delete s156MemoryEdits[key];s151RenderMemory();s156Persist();showNotice('Kaydedildi.');}return;
    }
    if(s156MemoryEdits[key]){delete s156MemoryEdits[key];s151RenderMemory();return;}
    var undo=s156MemoryUndo[key];if(!undo)return;
    if(kind==='service'){var serviceKey=s155ServiceKey(undo.entry);s150Services=s150Services.filter(function(x){return s155ServiceKey(x)!==serviceKey;}).concat(undo.before);s155RefreshService(undo.entry);}
    else{var identity=s150MemoryIdentity(undo.entry),old=s150Services.slice();s102Memory=s102Memory.filter(function(x){return !(x.company===activeCompany&&s150MemoryIdentity(x)===identity);}).concat(undo.before);s150Services=s150Services.filter(function(x){return !(x.company===activeCompany&&x.identity===identity);}).concat(undo.services);state.records.forEach(function(r){if(s102Identity(r)===identity){r.arpCode=undo.entry.arpCode;r.unvan=undo.entry.unvan;r.s102Confirmed='';r.s102NeedsConfirmation=false;s102Restore(r);}});s155RefreshChangedServices(old,s150Services);}
    delete s156MemoryUndo[key];s151Persist();render();showNotice('Geri alındı.');
  }
  function s156PackRecord(r){
    var x=s156Clone(r);['open','linesOpen','warnings','sourceFlat','s102Match'].forEach(function(k){delete x[k];});x.company=x.company||activeCompany;
    if(!x.s156Changed){delete x.s156Draft;delete x.s156Editing;delete x.s156Changed;}
    x.lines.forEach(function(l){if(!l.s156Changed){delete l.s156Draft;delete l.s156Editing;delete l.s156Changed;}});return x;
  }
  function s156WorkValues(){var result={};Object.keys(companyStates).forEach(function(c){result[c]=companyStates[c].records.filter(function(r){return r.status!=='reading';}).map(function(r){var x=s156PackRecord(r);x.company=c;return x;});});return result;}
  function s156Persist(){
    if(!s156Ready||s102Busy)return;
    try{s153Storage.setItem('fc_sales_work_v156',JSON.stringify(s156WorkValues()));s153Storage.setItem('fc_sales_row_undo_v156',JSON.stringify(s156MemoryUndo));}catch(e){showNotice(activeCompany==='PUSULA'?'Tarayıcıya kayıt yapılamadı. Tarayıcı depolamasını kontrol edin.':'Tarayıcıya kayıt yapılamadı. Kaydet ve Güncelle ile dosyanızı alın.');}
    s156UpdateSaveLight();
  }
  function s156QueuePersist(){if(s156PersistTimer)clearTimeout(s156PersistTimer);s156PersistTimer=setTimeout(s156Persist,250);}
  function s156LoadWork(){
    try{var all=JSON.parse(s153Storage.getItem('fc_sales_work_v156')||'{}');Object.keys(companyStates).forEach(function(c){if(!Array.isArray(all[c]))return;companyStates[c].records=all[c].filter(function(r){return r&&r.company===c&&typeof r.id==='string'&&Array.isArray(r.lines);}).slice(0,500);});s156MemoryUndo=JSON.parse(s153Storage.getItem('fc_sales_row_undo_v156')||'{}')||{};}catch(e){}
  }
  function s156FileValues(){var values={};values[s102MemoryKey]=JSON.stringify(s102Memory);values[s150ServiceKey]=JSON.stringify(s150Services);values.fc_sales_memory_undo_v1=JSON.stringify(s151Undo);Object.keys(HISTORY_KEYS).forEach(function(c){values[HISTORY_KEYS[c]]=JSON.stringify(companyStates[c].history);});values.fc_sales_work_v156=JSON.stringify(s156WorkValues());values.fc_sales_row_undo_v156=JSON.stringify(s156MemoryUndo);values.fc_sales_companies_v156=JSON.stringify(s156ExtraCompanies);values.fc_sales_dashboard_pusula_v1=JSON.stringify(s180DashboardIndex||{});return values;}
  function s156Stamp(values){var text=JSON.stringify(Object.keys(values).filter(function(k){return k!=='fc156_file_stamp';}).sort().map(function(k){return [k,values[k]];})),hash=2166136261;for(var i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619);}return String(hash>>>0)+':'+text.length;}
  function s156UpdateSaveLight(){var button=document.getElementById('s156SaveAll');if(!button||!s156Ready)return;var dirty=s156Stamp(s156FileValues())!==s156SavedStamp;button.classList.toggle('s156-unsaved',dirty);button.setAttribute('aria-label',dirty?'Kaydet ve Güncelle — Dosyaya Alınmamış Değişiklik Var':'Kaydet ve Güncelle');button.disabled=s102Busy;}
  async function s156Download(){
    if(s102Busy)return;s156Persist();
    try{var values=s156FileValues(),stamp=s156Stamp(values);values.fc156_file_stamp=stamp;
      var snapshot={format:'fc-portable-sales-v1',workspace:{companyId:window.SWWorkspace.companyId},id:'fc153-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),createdAt:new Date().toISOString(),values:values};
      var source=await s153BuildPortable(snapshot),url=URL.createObjectURL(new Blob([source],{type:'text/html;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='Soyturk_Works_Guncel.html';a.click();setTimeout(function(){URL.revokeObjectURL(url);},3000);
      s156SavedStamp=stamp;try{s153Storage.setItem('fc156_file_stamp',stamp);}catch(e){}s156UpdateSaveLight();showNotice('Güncel dosya indirildi. Diğer bilgisayara bu dosyayı gönderin.');
    }catch(e){showNotice('Dosya kaydedilemedi: '+e.message);}
  }
  function s156Keyboard(e){if((e.ctrlKey||e.metaKey)&&String(e.key).toLowerCase()==='f'&&page.style.display!=='none'){e.preventDefault();s157OpenSearch();}}
  // Reports remain stored for duplicate checks; the reporting UI is removed.
  renderMonth=function(){};updateCommitButton=function(){};
  s151RenderMemory=function(){if(!s156Ready)return;var panel=document.getElementById('s151MemoryPanel');panel.hidden=!state.search||state.records.some(function(r){return s156SearchMatches(r,state.search);});if(!state.search)return;document.getElementById('s151MemoryRows').innerHTML=s156MemoryMarkup(state.search);};
  ['s150Backup','s150Restore','s150MemoryFile','s151MemoryToggle','s151MemoryUndo','s153Portable','s82Report','s83CommitBtn'].forEach(function(id){var node=document.getElementById(id);if(node)node.remove();});
  if(s153PortableHelp)s153PortableHelp.remove();
  document.querySelectorAll('#page-satis .s82-report-controls,#page-satis .eyebrow,#page-satis .s79-topline p,#page-satis .s151-memory-panel>p,#page-satis .s151-memory-panel>h3').forEach(function(node){node.remove();});
  document.getElementById('s151MemorySearch').hidden=true;var migrationNote=document.getElementById('s151MigrationNote');if(migrationNote)migrationNote.hidden=true;
  var s156SearchBar=document.createElement('form');s156SearchBar.className='s156-searchbar';s156SearchBar.innerHTML='<input id="s156Search" type="search" placeholder="VKN, cari adı, kod veya açıklama ara…" aria-label="Cari ve fatura ara"><button type="submit" class="s79-btn">Ara</button><button id="s156SaveAll" type="button" class="s79-btn s156-save-all">Kaydet ve Güncelle</button>';
  s150Tools.insertBefore(s156SearchBar,s150Tools.firstChild);s156SearchBar.addEventListener('submit',function(e){e.preventDefault();s156Search(document.getElementById('s156Search').value);});
  document.getElementById('s156Search').addEventListener('input',function(e){if(!e.target.value)s156Search('');});document.getElementById('s156SaveAll').addEventListener('click',s156Download);
  document.getElementById('s151MemoryRows').addEventListener('click',s156MemoryClick);document.addEventListener('keydown',s156Keyboard);
  document.getElementById('s79List').addEventListener('input',s156DraftChange);
  document.getElementById('s79Filters').addEventListener('click',function(e){if(e.target.closest('[data-filter]')){state.search='';document.getElementById('s156Search').value='';s151MemoryOpen=false;document.getElementById('s151MemoryPanel').hidden=true;render();}});
  var s156Style=document.createElement('style');s156Style.textContent=
    '#page-satis .s156-searchbar{display:flex;gap:8px;width:100%;align-items:center}#page-satis #s156Search{flex:1;min-width:160px;font-size:14px;padding:13px 16px;border:1px solid #b5c7d8;border-radius:10px;background:#fff}#page-satis .s156-save-all{margin-left:auto;background:#173953;color:#fff;min-height:43px}#page-satis .s156-save-all.s156-unsaved{background:#d88d17;box-shadow:0 0 18px #e9b145aa;color:#172b40}'+
    '#page-satis .s79-company [data-sales-company]{transition:background .2s,box-shadow .2s;border-radius:10px}#page-satis .s79-company [data-sales-company="PUSULA"].active{background:#087cac;color:#fff;box-shadow:0 0 18px #42bfe777;border-color:#62d4f5}#page-satis .s79-company [data-sales-company="KIB"].active{background:#6b43af;color:#fff;box-shadow:0 0 18px #af88ec88;border-color:#c2a0fa}#page-satis .s79-company button.active{background:#237c76;color:#fff;box-shadow:0 0 16px #64d0bf77}#page-satis .s79-company button.active small{color:inherit}#page-satis .s79-company button:not(.active){opacity:.65}'+
    '#page-satis .s156-row-actions{display:flex;gap:7px;grid-column:1/-1;margin-top:8px}#page-satis .s156-row-save{background:#257b63;color:#fff}#page-satis input[readonly]{background:#f4f7fa;color:#41546b;cursor:default}#page-satis .s151-memory-panel{padding:12px;margin:0;box-shadow:none}#page-satis .s156-memory-result{padding:14px;border:1px solid #c8d6e3;border-radius:10px;margin:8px 0;background:#fff}#page-satis .s156-memory-result span,#page-satis .s156-memory-result small,#page-satis .s156-known-result span{display:block;color:#64758a;margin-top:5px}#page-satis .s156-memory-fields{display:grid;grid-template-columns:2fr 1fr 2fr 1fr;gap:10px;margin-top:10px}#page-satis .s156-memory-result label{font-size:11px;font-weight:600;color:#53677b}#page-satis .s156-memory-result input{display:block;width:100%;box-sizing:border-box;padding:9px;margin-top:5px;border:1px solid #bacbda;border-radius:6px}#page-satis .s156-known-result{padding:9px 14px;border-bottom:1px solid #dbe5ee}'+
    '#page-satis .page-desc,#page-satis .s79-stats,#page-satis .s82-report-controls,#page-satis #s82Report,#page-satis #s83CommitBtn,#page-satis .s150-description-banner,#page-satis .s102-review button{display:none!important}#page-satis .sales-shell>div[style*="font-size:9.5px"]{display:none}#page-satis .s156-row-actions button:disabled{opacity:.35;cursor:default}#page-satis .s151-warning{padding:8px 10px;font-size:11px}#page-satis .s150-line-review{font-size:11px}'+
    '@media(max-width:800px){#page-satis .s156-searchbar{flex-wrap:wrap}#page-satis #s156Search{flex-basis:65%}#page-satis .s156-memory-fields{grid-template-columns:1fr 1fr}}@media(prefers-reduced-motion:reduce){#page-satis .s79-company button{transition:none}}';document.head.append(s156Style);
  // Compact upload/search controls, shared by every company.
  var s157Toolbar=document.createElement('div');s157Toolbar.className='s157-upload-search';
  drop.parentNode.insertBefore(s157Toolbar,drop);
  s157Toolbar.appendChild(drop);s157Toolbar.appendChild(s156SearchBar);
  s157Toolbar.appendChild(document.getElementById('s156SaveAll'));
  drop.setAttribute('role','button');drop.setAttribute('tabindex','0');
  drop.setAttribute('aria-label','İzibiz XML veya ZIP sürükle ya da seç');
  drop.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();input.click();}});
  document.getElementById('s156Search').placeholder='VKN, Cari Adı, Kod veya Açıklama Ara..';
  var s157Dialog=document.createElement('dialog');s157Dialog.id='s157SearchDialog';
  s157Dialog.setAttribute('aria-label','Fatura Ara');
  s157Dialog.innerHTML='<form id="s157SearchForm"><input id="s157SearchInput" type="search" placeholder="VKN, Cari Adı, Kod veya Açıklama Ara.." aria-label="VKN, Cari Adı, Kod veya Açıklama Ara" autocomplete="off"><button type="submit" class="s79-btn">Ara</button><button id="s157SearchClose" type="button" class="s79-btn" aria-label="Aramayı Kapat">×</button></form>';
  page.appendChild(s157Dialog);
  function s157OpenSearch(){var field=document.getElementById('s157SearchInput');field.value=state.search||'';if(!s157Dialog.open)s157Dialog.showModal();field.focus();field.select();}
  function s157SubmitSearch(e){e.preventDefault();var query=document.getElementById('s157SearchInput').value;s157Dialog.close();s156Search(query);var target=document.getElementById(document.getElementById('s151MemoryPanel').hidden?'s79List':'s151MemoryPanel');if(target&&target.scrollIntoView)target.scrollIntoView({block:'start'});}
  document.getElementById('s157SearchForm').addEventListener('submit',s157SubmitSearch);
  document.getElementById('s157SearchClose').addEventListener('click',function(){s157Dialog.close();});
  s157Dialog.addEventListener('keydown',function(e){if(e.key==='Escape'&&s157Dialog.open){e.preventDefault();e.stopPropagation();s157Dialog.close();}},true);
  s157Dialog.addEventListener('cancel',function(e){e.preventDefault();if(s157Dialog.open)s157Dialog.close();});
  s157Dialog.addEventListener('click',function(e){if(e.target===s157Dialog){var rect=s157Dialog.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)s157Dialog.close();}});
  var s157Style=document.createElement('style');s157Style.textContent=
    '#page-satis .s157-upload-search{display:flex;align-items:center;gap:16px;flex:0 0 100%;min-width:0;flex-wrap:wrap}'+
    '#page-satis #s79Drop{flex:0 0 270px;width:270px;box-sizing:border-box;min-height:216px;padding:15px 18px;align-items:flex-start;text-align:left;border-radius:10px}'+
    '#page-satis #s79Drop strong{font-size:13px}#page-satis #s79Drop span{font-size:11px}'+
    '#page-satis .s156-searchbar{flex:0 1 auto;width:auto;max-width:100%;flex-wrap:nowrap;gap:6px}'+
    '#page-satis #s156Search{flex:0 1 285px;width:285px;min-width:0;box-sizing:border-box;font-size:13px;padding:11px 10px}'+
    '#page-satis #s156Search::placeholder,#s157SearchInput::placeholder{color:#8b97a5;opacity:1}'+
    '#page-satis #s157SearchDialog{padding:14px;border:1px solid #cbd6e1;border-radius:12px;background:#fff;color:#17324f;box-shadow:0 15px 55px #17324f33;width:420px;max-width:calc(100vw - 32px);box-sizing:border-box;margin:15vh auto auto}'+
    '#s157SearchDialog::backdrop{background:#142e4b33}#s157SearchForm{display:flex;align-items:center;gap:7px}#s157SearchInput{flex:1;min-width:0;padding:11px 10px;border:1px solid #b5c7d8;border-radius:8px;font:inherit;font-size:13px;box-sizing:border-box}'+
    '#page-satis #s156Search:focus,#s157SearchInput:focus{outline:2px solid #498ab8;outline-offset:2px}'+
    '@media(max-width:600px){#page-satis .s157-upload-search{gap:10px}#page-satis #s79Drop{flex-basis:250px;width:250px}#page-satis #s156Search{width:285px;flex-basis:285px}#page-satis .s157-upload-search>.s156-save-all{margin-left:0}}';
  document.head.append(s157Style);

  // Pusula'da hizmet hafızası her satır için ayrı ve geri alınabilir.
  function s180MemoryKey(r,l){return 'row:'+s155ServiceKey(s155ServiceItem(r,l));}
  function s180VerifiedEmptyDescription(r,l){var entries=s150ServiceEntries(r,l);return entries.length===1&&!entries[0].forgotten&&!entries[0].usePdfDescription&&!String(entries[0].lineDescription||'').trim()&&s150ServiceSignature(entries[0])===s150ServiceSignature(l);}
  function s180MemoryButtons(r,l){
    var entry=s155ServiceItem(r,l),matches=s156Related(entry),saved=matches.length===1&&!matches[0].forgotten&&s150ServiceSignature(matches[0])===s150ServiceSignature(entry)&&s150Text(matches[0].lineDescription)===s150Text(entry.lineDescription);
    return '<div class="s180-memory-actions"><button type="button" class="s79-btn s180-memory-save" data-action="s156-memory-save"'+(saved||l.s156Editing?' disabled':'')+'>'+(saved?'Hafızada':'Hafızaya Kaydet')+'</button><button type="button" class="s79-btn" data-action="s156-memory-undo"'+(!s156MemoryUndo[s180MemoryKey(r,l)]?' disabled':'')+'>Hafızadan Geri Al</button></div>';
  }
  function s180SaveMemory(r,index){
    var l=r.lines[index];if(!l||l.s156Editing||s102Busy)return;
    var entry=s155ServiceItem(r,l),key=s180MemoryKey(r,l);
    if(s102Warnings(r).length||!s150ValidService(entry)){showNotice('Önce cari ve satırdaki eksik bilgileri tamamlayın.');return;}
    var before=s156Clone(s156Related(entry));
    s150Services=s150Services.filter(function(x){return s155ServiceKey(x)!==s155ServiceKey(entry);});
    s150Services.push(entry);s156MemoryUndo[key]={before:before,after:s156Clone(entry)};
    s151Persist();s156Persist();render();showNotice('Bu satırın eşleşmesi hafızaya kaydedildi.');
  }
  function s180UndoMemory(r,index){
    var l=r.lines[index];if(!l||s102Busy)return;var entry=s155ServiceItem(r,l),key=s180MemoryKey(r,l),undo=s156MemoryUndo[key];if(!undo)return;
    var now=s156Related(entry);if(now.length!==1||JSON.stringify(now[0])!==JSON.stringify(undo.after)){showNotice('Bu eşleşme daha sonra değişmiş; yanlış bir kaydı silmemek için hafıza geri alınmadı.');return;}
    s150Services=s150Services.filter(function(x){return s155ServiceKey(x)!==s155ServiceKey(entry);}).concat(s156Clone(undo.before));
    if(!undo.before.length)s150Services.push(Object.assign({},entry,{forgotten:true}));
    delete s156MemoryUndo[key];s151Persist();s156Persist();render();showNotice('Yalnızca bu satırın hafıza kaydı geri alındı.');
  }
  // Görünüm ve özet yalnızca Pusula çalışma alanına uygulanır.
  var s180Dashboard=document.createElement('section');s180Dashboard.className='s180-dashboard';
  s180Dashboard.innerHTML='<div class="s180-dash-head"><div><span class="s180-kicker">SATIŞ GENEL BAKIŞI</span><h3>Satış faturaları özeti</h3><p>Bu cihazda yüklenen XML’lerden hesaplanır; tüm satışları kapsamayabilir.</p></div><div class="s184-dashboard-tools"><label class="s184-year-picker"><span>Yıl</span><select id="s180Year" aria-label="Yıl seçin"></select></label><button type="button" id="s180Theme" class="s79-btn">☀ Açık mod</button></div></div><div class="s184-period-head"><div><span>SEÇİLİ DÖNEM</span><strong id="s184PeriodTitle"></strong></div><p id="s184YearSummary"></p></div><div id="s180Cards" class="s180-cards"></div><div class="s184-chart-head"><div><h4>Aylık fatura görünümü</h4><p>Bir ay seçerek adet ve tutarı inceleyin.</p></div><span>Fatura adedi</span></div><div id="s180Months" class="s180-months"></div>';
  page.querySelector('.s79-top').after(s180Dashboard);
  var s180List=document.getElementById('s79List'),s180Columns=document.createElement('div'),s180Preview=document.createElement('aside');
  s180Columns.className='s180-columns';s180List.parentNode.insertBefore(s180Columns,s180List);s180Columns.appendChild(s180List);
  s180Preview.className='s180-preview';s180Preview.innerHTML='<div class="s180-preview-title"><strong>Fatura önizlemesi</strong><span id="s181PreviewKind">Belge seçin</span></div><div class="s180-preview-stage" id="s180PreviewStage"><div class="s180-preview-paper" id="s180PreviewPaper"><p>Bir fatura seçtiğinizde bilgileri burada görüntülenir.</p></div></div><div class="s180-preview-tools"><button type="button" class="s79-btn" id="s180ZoomOut" aria-label="Uzaklaştır">⌕ −</button><output id="s180ZoomValue">%100</output><button type="button" class="s79-btn" id="s180ZoomIn" aria-label="Yakınlaştır">⌕ +</button><button type="button" class="s79-btn" id="s180Pan" aria-pressed="false" title="Sürükle">✋</button><button type="button" class="s79-btn" id="s180Text" aria-pressed="true" title="Metni seç">↖</button></div><small id="s181PreviewNote">PDF yükleyin ve bir fatura seçin.</small>';s180Columns.appendChild(s180Preview);
  var s180Zoom=1,s180Dragging=false,s180Hand=false,s180Point=null;
  function s180ShowPreview(r){
    s181Selected=r;var token=++s181PreviewToken,paper=document.getElementById('s180PreviewPaper'),verifiedSource=r.sourceKind==='xml'&&r.sourceDocNo&&String(r.sourceDocNo).toUpperCase()===String(r.docNo||'').toUpperCase(),pdf=verifiedSource?s181Pdfs.get(String(r.docNo||'').toUpperCase()):null,t=totals(r);paper.classList.remove('s181-pdf-paper','s183-blank');
    document.getElementById('s181Remove').hidden=!pdf;
    if(pdf&&!pdf.conflict){document.getElementById('s181PreviewKind').textContent='Özgün PDF';document.getElementById('s181PreviewNote').textContent='PDF içindeki fatura numarasıyla eşleştirildi.';paper.innerHTML='<p>PDF açılıyor…</p>';s181RenderPdf(pdf,token);return;}
    document.getElementById('s181PreviewKind').textContent='XML görünümü';document.getElementById('s181PreviewNote').textContent=!verifiedSource?'PDF eşleşmesi için özgün XML’i yeniden yükleyin veya fatura numarasını düzeltin.':pdf&&pdf.conflict?'Bu numara için farklı PDF’ler var; kontrol edilmeden gösterilmez.':'Bu fatura için PDF yüklenmedi; gösterim XML bilgilerinden oluşturuldu.';
    paper.innerHTML='<h3>FATURA</h3><p><b>Fatura No:</b> '+htmlEsc(r.docNo||'—')+'<br><b>Tarih:</b> '+htmlEsc(r.date||'—')+'</p><hr><p><b>Alıcı</b><br>'+htmlEsc(r.unvan||'—')+'<br>'+htmlEsc(r.sourceAddress||'')+'</p><table><thead><tr><th>Hizmet</th><th>Adet</th><th>Tutar</th></tr></thead><tbody>'+r.lines.map(function(l){return '<tr><td>'+htmlEsc(l.sourceDescription||'—')+'</td><td>'+htmlEsc(l.quantity)+'</td><td>'+money((+l.quantity||0)*(+l.price||0))+' ₺</td></tr>';}).join('')+'</tbody></table><p class="s180-paper-total"><b>Toplam: '+money(t.net)+' ₺</b></p>';
  }
  function s180SetZoom(value){s180Zoom=Math.max(.6,Math.min(2.5,value));document.getElementById('s180PreviewPaper').style.zoom=String(s180Zoom);document.getElementById('s180ZoomValue').textContent='%'+Math.round(s180Zoom*100);}
  document.getElementById('s180ZoomOut').addEventListener('click',function(){s180SetZoom(s180Zoom-.2);});document.getElementById('s180ZoomIn').addEventListener('click',function(){s180SetZoom(s180Zoom+.2);});
  var s180Stage=document.getElementById('s180PreviewStage');function s180Mode(hand){s180Hand=hand;s180Stage.classList.toggle('hand',hand);document.getElementById('s180Pan').setAttribute('aria-pressed',String(hand));document.getElementById('s180Text').setAttribute('aria-pressed',String(!hand));}
  document.getElementById('s180Pan').addEventListener('click',function(){s180Mode(true);});document.getElementById('s180Text').addEventListener('click',function(){s180Mode(false);});
  s180Stage.addEventListener('pointerdown',function(e){if(!s180Hand||e.button!==0)return;s180Dragging=true;s180Point={x:e.clientX,y:e.clientY,left:s180Stage.scrollLeft,top:s180Stage.scrollTop};s180Stage.setPointerCapture(e.pointerId);});s180Stage.addEventListener('pointermove',function(e){if(s180Dragging&&s180Point){s180Stage.scrollLeft=s180Point.left-(e.clientX-s180Point.x);s180Stage.scrollTop=s180Point.top-(e.clientY-s180Point.y);}});s180Stage.addEventListener('pointerup',function(){s180Dragging=false;});s180Stage.addEventListener('pointercancel',function(){s180Dragging=false;});
  // PDF dosyaları firma kapsamındaki tarayıcı veritabanında saklanır.
  var s181Pdfs=new Map(),s181Selected=null,s181PreviewToken=0,s181Busy=false,s181DbPromise=null;
  function s181Db(){if(!s181DbPromise)s181DbPromise=new Promise(function(resolve,reject){var req=indexedDB.open(window.SWWorkspace.databaseName('PusulaSalesPdf'),1);req.onupgradeneeded=function(){req.result.createObjectStore('pdfs',{keyPath:'number'});};req.onsuccess=function(){resolve(req.result);};req.onerror=function(){reject(req.error);};});return s181DbPromise;}
  async function s182Clear(){
    if(activeCompany!=='PUSULA'||s102Busy||s181Busy){showNotice('Dosya işlemi bittikten sonra temizleyin.');return;}
    s181Busy=true;var button=document.getElementById('s79ClearBtn'),upload=document.getElementById('s181Upload');button.disabled=true;upload.disabled=true;
    try{
      await s181Ready;var db=await s181Db();await new Promise(function(resolve,reject){var tx=db.transaction('pdfs','readwrite');tx.objectStore('pdfs').clear();tx.oncomplete=resolve;tx.onerror=function(){reject(tx.error);};tx.onabort=function(){reject(tx.error);};});
      s181Pdfs.clear();++s181PreviewToken;s181Selected=null;Object.keys(state.fileUrls).forEach(function(k){URL.revokeObjectURL(state.fileUrls[k]);});state.fileUrls={};state.records=[];state.pendingExport=[];state.history=[];state.filter='all';state.issueFilter='';state.search='';
      s180DashboardIndex={};s180DashboardStamp='{}';s184Month=null;s153Storage.setItem('fc_sales_dashboard_pusula_v1','{}');s153Storage.setItem(HISTORY_KEYS.PUSULA,'[]');
      if(s156PersistTimer){clearTimeout(s156PersistTimer);s156PersistTimer=null;}if(s156Ready)document.getElementById('s156Search').value='';s151MemoryOpen=false;document.getElementById('s151MemoryPanel').hidden=true;
      var paper=document.getElementById('s180PreviewPaper');paper.classList.remove('s181-pdf-paper');paper.classList.add('s183-blank');paper.innerHTML='<p>Bir fatura seçtiğinizde bilgileri burada görüntülenir.</p>';document.getElementById('s181PreviewKind').textContent='Belge seçin';document.getElementById('s181PreviewNote').textContent='PDF yükleyin ve bir fatura seçin.';document.getElementById('s181Remove').hidden=true;s180SetZoom(1);s180Stage.scrollTop=0;s180Stage.scrollLeft=0;
      s156Persist();render();showNotice('Faturalar, PDF’ler ve fatura özeti temizlendi. Cari ve hizmet eşleştirmeleri korundu.');window.SWClearDone?.('s79ClearBtn');
    }catch(e){showNotice('Temizleme tamamlanamadı. Tarayıcı depolamasını kontrol edip yeniden deneyin.');}
    finally{s181Busy=false;button.disabled=false;upload.disabled=false;}
  }
  async function s181Load(){try{var db=await s181Db(),rows=await new Promise(function(resolve,reject){var req=db.transaction('pdfs','readonly').objectStore('pdfs').getAll();req.onsuccess=function(){resolve(req.result);};req.onerror=function(){reject(req.error);};});rows.forEach(function(x){if(x&&/^PUS\d{13}$/.test(x.number)&&x.blob instanceof Blob)s181Pdfs.set(x.number,x);});s181UpdateStatus();if(s181Selected&&activeCompany==='PUSULA')s180ShowPreview(s181Selected);}catch(e){document.getElementById('s181Status').textContent='PDF hafızası açılamadı; bu oturumda yüklemeyi deneyin.';}}
  async function s181Persist(rows){var db=await s181Db();await new Promise(function(resolve,reject){var tx=db.transaction('pdfs','readwrite'),store=tx.objectStore('pdfs');rows.forEach(function(x){store.put(x);});tx.oncomplete=resolve;tx.onerror=function(){reject(tx.error);};tx.onabort=function(){reject(tx.error);};});}
  function s181UpdateStatus(){var matched=0,conflicts=0;s181Pdfs.forEach(function(pdf,id){if(pdf.conflict)conflicts++;else if(state.records.some(function(r){return r.sourceKind==='xml'&&String(r.sourceDocNo||'').toUpperCase()===id&&String(r.docNo||'').toUpperCase()===id;}))matched++;});document.getElementById('s181Status').textContent=s181Pdfs.size+' PDF kayıtlı · '+matched+' fatura ile eşleşti'+(conflicts?' · '+conflicts+' çelişkili PDF':'');}
  async function s181RenderPdf(entry,token){var pdf=null;try{
    if(typeof pdfjsLib==='undefined')throw new Error('PDF görüntüleyici hazır değil.');
    pdf=await pdfjsLib.getDocument({data:await entry.blob.arrayBuffer(),isEvalSupported:false}).promise;
    var paper=document.getElementById('s180PreviewPaper'),fragment=document.createDocumentFragment(),width=Math.max(180,s180Stage.clientWidth-24),baseScale=1;
    for(var i=1;i<=pdf.numPages;i++){
      if(token!==s181PreviewToken||activeCompany!=='PUSULA')return;var p=await pdf.getPage(i),base=p.getViewport({scale:1});if(i===1)baseScale=width/base.width;var vp=p.getViewport({scale:baseScale});
      var sheet=document.createElement('div'),canvas=document.createElement('canvas'),layer=document.createElement('div'),ratio=Math.min(Math.max(window.devicePixelRatio||1,2),3);sheet.className='s181-pdf-sheet';sheet.style.width=Math.ceil(vp.width)+'px';sheet.style.height=Math.ceil(vp.height)+'px';canvas.width=Math.ceil(vp.width*ratio);canvas.height=Math.ceil(vp.height*ratio);canvas.style.width=Math.ceil(vp.width)+'px';canvas.style.height=Math.ceil(vp.height)+'px';layer.className='s181-pdf-text';layer.style.setProperty('--scale-factor',String(vp.scale));sheet.append(canvas,layer);fragment.appendChild(sheet);
      await p.render({canvasContext:canvas.getContext('2d'),viewport:vp,transform:ratio===1?null:[ratio,0,0,ratio,0,0]}).promise;
      var content=await p.getTextContent();if(typeof pdfjsLib.TextLayer==='function')await new pdfjsLib.TextLayer({textContentSource:content,container:layer,viewport:vp}).render();
    }
    if(token!==s181PreviewToken||activeCompany!=='PUSULA')return;paper.replaceChildren(fragment);paper.classList.add('s181-pdf-paper');s180Stage.scrollTop=0;s180Stage.scrollLeft=0;
  }catch(e){if(token===s181PreviewToken){document.getElementById('s181PreviewKind').textContent='PDF açılamadı';document.getElementById('s181PreviewNote').textContent='PDF görüntülenemedi; dosyayı yeniden yükleyin.';document.getElementById('s180PreviewPaper').textContent='PDF önizleme açılamadı.';}}finally{if(pdf)try{await pdf.destroy();}catch(e){}}}
  async function s181Identify(bytes,name){
    if(bytes.byteLength>8*1024*1024||bytes.byteLength<5||new TextDecoder('ascii').decode(bytes.slice(0,5))!=='%PDF-')throw new Error('Geçersiz veya çok büyük PDF.');
    var pdf=await pdfjsLib.getDocument({data:bytes.slice(),isEvalSupported:false}).promise,text='';try{if(pdf.numPages>20)throw new Error('PDF sayfa sınırını aşıyor.');for(var i=1;i<=pdf.numPages;i++){var page=await pdf.getPage(i),content=await page.getTextContent();text+=' '+content.items.map(function(x){return x.str||'';}).join(' ');}}finally{await pdf.destroy();}
    var ids=Array.from(new Set((text.toUpperCase().match(/\bPUS\d{13}\b/g)||[]))),named=Array.from(new Set((name.toUpperCase().match(/\bPUS\d{13}\b/g)||[])));
    if(ids.length!==1||named.length>1||named.length===1&&named[0]!==ids[0])throw new Error('Fatura numarası kesin doğrulanamadı.');
    var digest=await crypto.subtle.digest('SHA-256',bytes);return {number:ids[0],hash:Array.from(new Uint8Array(digest)).map(function(x){return x.toString(16).padStart(2,'0');}).join(''),blob:new Blob([bytes],{type:'application/pdf'}),conflict:false};
  }
  async function s181Accept(files){
    if(activeCompany!=='PUSULA'||s181Busy)return;var items=Array.from(files||[]).filter(function(f){return /\.(?:pdf|zip)$/i.test(f.name);});if(!items.length){showNotice('PDF veya PDF içeren ZIP dosyası seçin.');return;}if(typeof JSZip==='undefined'||typeof pdfjsLib==='undefined'){showNotice('PDF veya ZIP okuyucu henüz yüklenmedi; sayfayı yenileyin.');return;}
    s181Busy=true;document.getElementById('s181Upload').disabled=true;var added=0,duplicates=0,failed=0,conflicts=0,changes=new Map(),count=0;await s181Ready;
    async function add(bytes,name){if(++count>500){failed++;return;}try{var x=await s181Identify(bytes,name),existing=changes.get(x.number)||s181Pdfs.get(x.number);if(existing&&existing.conflict){conflicts++;return;}if(existing&&existing.hash===x.hash){duplicates++;return;}if(existing&&existing.hash!==x.hash){existing=Object.assign({},existing,{conflict:true});changes.set(x.number,existing);conflicts++;return;}changes.set(x.number,x);added++;}catch(e){failed++;}}
    try{for(var f of items){if(activeCompany!=='PUSULA')break;if(/\.pdf$/i.test(f.name)){await add(new Uint8Array(await f.arrayBuffer()),f.name);}else{try{var zip=await JSZip.loadAsync(f,{checkCRC32:true}),entries=Object.values(zip.files).filter(function(e){return !e.dir&&/\.pdf$/i.test(e.name);}),size=0;if(!entries.length||entries.length>500)throw new Error('ZIP PDF sınırı');for(var e of entries){size+=e._data?.uncompressedSize||0;if(size>100*1024*1024||(e._data?.uncompressedSize||0)>8*1024*1024){failed++;continue;}await add(await e.async('uint8array'),e.name);if(count%10===0){document.getElementById('s181Status').textContent=count+' PDF kontrol edildi…';await new Promise(function(resolve){setTimeout(resolve,0);});}}}catch(e){failed++;}}}
      var rows=Array.from(changes.values());if(rows.length){try{await s181Persist(rows);}catch(e){showNotice('PDF’ler kalıcı kaydedilemedi; tarayıcı depolama alanını kontrol edin.');return;}rows.forEach(function(x){s181Pdfs.set(x.number,x);});}s181UpdateStatus();if(s181Selected)s180ShowPreview(s181Selected);showNotice(added+' PDF doğrulandı.'+(duplicates?' '+duplicates+' aynı PDF zaten kayıtlı.':'')+(conflicts?' '+conflicts+' fatura için farklı PDF bulundu; gösterim durduruldu.':'')+(failed?' '+failed+' PDF doğrulanamadı ve eklenmedi.':''));
    }finally{s181Busy=false;document.getElementById('s181Upload').disabled=false;}
  }
  var s181Remove=document.createElement('button');s181Remove.type='button';s181Remove.id='s181Remove';s181Remove.className='s79-btn';s181Remove.textContent='Bu PDF eşleşmesini kaldır';s181Remove.hidden=true;s180Preview.appendChild(s181Remove);
  s181Remove.addEventListener('click',async function(){if(!s181Selected||activeCompany!=='PUSULA'||s181Busy)return;var number=String(s181Selected.docNo||'').toUpperCase();s181Busy=true;s181Remove.disabled=true;document.getElementById('s181Upload').disabled=true;try{var db=await s181Db();await new Promise(function(resolve,reject){var tx=db.transaction('pdfs','readwrite');tx.objectStore('pdfs').delete(number);tx.oncomplete=resolve;tx.onerror=function(){reject(tx.error);};});s181Pdfs.delete(number);s181UpdateStatus();s180ShowPreview(s181Selected);showNotice('Seçili faturanın PDF eşleşmesi kaldırıldı.');}catch(e){showNotice('PDF eşleşmesi kaldırılamadı.');}finally{s181Busy=false;s181Remove.disabled=false;document.getElementById('s181Upload').disabled=false;}});
  var s181Controls=document.createElement('div');s181Controls.className='s181-upload';s181Controls.innerHTML='<button type="button" class="s79-btn" id="s181Upload">PDF / ZIP yükle</button><input type="file" id="s181Files" accept=".pdf,.zip,application/pdf,application/zip" multiple hidden><span id="s181Status" role="status">PDF hafızası açılıyor…</span><span>Dosyaları bu alana da sürükleyebilirsiniz.</span>';
  document.querySelector('#page-satis .s79-actions').appendChild(s181Controls);document.getElementById('s181Upload').addEventListener('click',function(){document.getElementById('s181Files').click();});document.getElementById('s181Files').addEventListener('change',function(){s181Accept(this.files);this.value='';});['dragenter','dragover'].forEach(function(name){s181Controls.addEventListener(name,function(e){e.preventDefault();s181Controls.classList.add('drag');});});['dragleave','drop'].forEach(function(name){s181Controls.addEventListener(name,function(e){e.preventDefault();s181Controls.classList.remove('drag');});});s181Controls.addEventListener('drop',function(e){s181Accept(e.dataTransfer.files);});var s181Ready=activeCompany==='PUSULA'?s181Load():Promise.resolve();
  var s180Import=document.createElement('div');s180Import.className='s180-import';
  s180Import.innerHTML='<button type="button" class="s79-btn" id="s180ImportButton">Logo örneklerini karşılaştır</button><input type="file" id="s180ImportFile" accept=".xml,application/xml,text/xml" hidden><span>Önce aynı faturaların İzibiz XML’lerini yükleyin; ardından Logo örnek XML’ini seçin.</span>';
  document.querySelector('#page-satis .s79-actions').appendChild(s180Import);
  // Pusula için iki yükleme alanı aynı ölçüde ve yan yana durur.
  if(activeCompany==='PUSULA'){
    var s183Uploads=document.createElement('div');s183Uploads.className='s183-uploads';s157Toolbar.parentNode.insertBefore(s183Uploads,s157Toolbar);s183Uploads.append(drop,s181Controls);
    var s183XmlIcon=document.createElement('span');s183XmlIcon.className='s183-upload-icon s183-xml-icon';s183XmlIcon.setAttribute('aria-hidden','true');s183XmlIcon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4M9 12l-2 2 2 2m6-4 2 2-2 2m-3-5-1 6"/></svg>';drop.prepend(s183XmlIcon);
    drop.querySelector('strong').textContent='İzibiz XML dosyaları';drop.querySelector('span:not(.s183-upload-icon)').textContent='XML veya ZIP dosyalarını sürükleyin';var s183XmlAction=document.createElement('span');s183XmlAction.className='s183-upload-action';s183XmlAction.textContent='Dosya seç';drop.appendChild(s183XmlAction);
    var s183PdfIcon=document.createElement('span');s183PdfIcon.className='s183-upload-icon s183-pdf-icon';s183PdfIcon.setAttribute('aria-hidden','true');s183PdfIcon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4M9 12h6M9 15h6M9 18h4"/></svg>';var s183PdfTitle=document.createElement('strong');s183PdfTitle.textContent='Fatura PDF dosyaları';var s183PdfHint=document.createElement('span');s183PdfHint.className='s183-upload-hint';s183PdfHint.textContent='PDF veya ZIP dosyalarını sürükleyin';var s183PdfButton=document.getElementById('s181Upload'),s183PdfInput=document.getElementById('s181Files'),s183PdfStatus=document.getElementById('s181Status');s183PdfButton.textContent='Dosya seç';s181Controls.replaceChildren(s183PdfIcon,s183PdfTitle,s183PdfHint,s183PdfButton,s183PdfInput,s183PdfStatus);s181Controls.addEventListener('click',function(e){if(!s183PdfButton.disabled&&!e.target.closest('button,input'))s183PdfInput.click();});
  }
  document.getElementById('s180ImportButton').addEventListener('click',function(){document.getElementById('s180ImportFile').click();});
  document.getElementById('s180ImportFile').addEventListener('change',async function(){
    var file=this.files[0];this.value='';if(!file||activeCompany!=='PUSULA'||s102Busy)return;
    if(file.size>20*1024*1024){showNotice('Logo örneği 20 MB sınırını aşıyor.');return;}
    try{
      var source=new TextDecoder('windows-1254').decode(await file.arrayBuffer());
      if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(source))throw new Error('XML bildirimleri güvenli değil.');
      var xml=new DOMParser().parseFromString(source,'application/xml');if(xml.querySelector('parsererror')||xml.documentElement.localName!=='SALES_INVOICES')throw new Error('Geçerli bir Logo satış XML dosyası seçin.');
      function child(node,name){var x=Array.from(node.children).find(function(y){return y.localName===name;});return x?x.textContent.trim():'';}
      var logos=Array.from(xml.documentElement.children).filter(function(x){return x.localName==='INVOICE';}),byDoc=new Map(),duplicate=new Set();
      logos.forEach(function(x){var no=child(x,'DOC_NUMBER');if(byDoc.has(no))duplicate.add(no);else byDoc.set(no,x);});
      var proposals=new Map(),conflicts=new Set(),matched=0,skipped=0;
      state.records.forEach(function(r){
        var ref=byDoc.get(r.docNo);if(!ref||duplicate.has(r.docNo)){skipped++;return;}
        var linesNode=Array.from(ref.children).find(function(x){return x.localName==='TRANSACTIONS';});
        var tx=linesNode?Array.from(linesNode.children).filter(function(x){return x.localName==='TRANSACTION';}):[];
        if(child(ref,'DATE')!==r.date||child(ref,'ARP_CODE')!==r.arpCode||tx.length!==r.lines.length||!Number.isFinite(r.sourceNet)||Math.abs(Number(child(ref,'TOTAL_NET'))-r.sourceNet)>.05||s102Warnings(r).length||(r.sourceWarnings||[]).length){skipped++;return;}
        var entries=[];for(var i=0;i<tx.length;i++){
          var l=r.lines[i],t=tx[i],draft=Object.assign({},l,{s150Edited:true,lineDescription:child(t,'DESCRIPTION')});
          if(child(t,'MASTER_CODE')!==l.code||child(t,'GL_CODE1')!==s150Gl(l)||Math.abs(Number(child(t,'QUANTITY'))-Number(l.quantity))>.0001||Math.abs(Number(child(t,'PRICE'))-Number(l.price))>.0001||Math.abs(Number(child(t,'VAT_RATE'))-Number(l.vat))>.0001){entries=[];break;}
          var entry=s155ServiceItem(r,draft);if(!s150ValidService(entry)){entries=[];break;}entries.push({entry:entry,record:r,line:l});
        }
        if(entries.length!==r.lines.length){skipped++;return;}matched++;
        entries.forEach(function(p){var key=s155ServiceKey(p.entry),old=proposals.get(key);if(old&&(s150ServiceSignature(old.entry)!==s150ServiceSignature(p.entry)||s150Text(old.entry.lineDescription)!==s150Text(p.entry.lineDescription)))conflicts.add(key);else if(!old)proposals.set(key,p);});
      });
      var applied=0;proposals.forEach(function(p,key){if(conflicts.has(key))return;var before=s156Clone(s156Related(p.entry));s150Services=s150Services.filter(function(x){return s155ServiceKey(x)!==key;});s150Services.push(p.entry);s156MemoryUndo['row:'+key]={before:before,after:s156Clone(p.entry)};applied++;});
      state.records.forEach(function(r){r.lines.forEach(function(l){var key=s155ServiceKey(s155ServiceItem(r,l)),proposal=proposals.get(key);if(proposal&&!conflicts.has(key)){l.lineDescription=proposal.entry.lineDescription;l.s150Edited=true;}});});
      s151Persist();s156Persist();render();showNotice(matched+' fatura karşılaştırıldı; '+applied+' satır eşleşmesi kaydedildi.'+(skipped?' '+skipped+' fatura tam eşleşmedi ve değiştirilmedi.':'')+(conflicts.size?' '+conflicts.size+' çelişkili eşleşme kaydedilmedi.':''));
    }catch(error){showNotice('Logo örneği okunamadı: '+error.message);}
  });
  var s180Theme='dark',s180DashboardIndex={},s180DashboardStamp='';try{s180Theme=s153Storage.getItem('fc_sales_pusula_theme')||'dark';s180DashboardIndex=JSON.parse(s153Storage.getItem('fc_sales_dashboard_pusula_v1')||'{}')||{};s180DashboardStamp=JSON.stringify(s180DashboardIndex);}catch(e){s180DashboardIndex={};}
  function s180SetTheme(){page.classList.toggle('s180-pusula',activeCompany==='PUSULA');page.classList.toggle('s180-light',activeCompany==='PUSULA'&&s180Theme==='light');document.getElementById('s180Theme').textContent=s180Theme==='dark'?'☀ Açık mod':'☾ Koyu mod';document.getElementById('s79ClearBtn').textContent=activeCompany==='PUSULA'?'Temizle':'Çalışma Listesini Temizle';}
  document.getElementById('s180Theme').addEventListener('click',function(){s180Theme=s180Theme==='dark'?'light':'dark';try{s153Storage.setItem('fc_sales_pusula_theme',s180Theme);}catch(e){}s180SetTheme();});
  var s184Month=null;
  document.getElementById('s180Year').addEventListener('change',function(){s184Month=null;s180RenderDashboard();});
  document.getElementById('s180Months').addEventListener('click',function(e){var button=e.target.closest('button[data-s184-month]');if(!button)return;s184Month=Number(button.dataset.s184Month);s180RenderDashboard();});
  function s180RenderDashboard(){
    s180SetTheme();if(activeCompany!=='PUSULA')return;
    var year=document.getElementById('s180Year'),selected=year.value,years=[new Date().getFullYear()];
    state.records.forEach(function(r){var d=isoDate(r.date),amount=Number.isFinite(r.sourceNet)?r.sourceNet:totals(r).net;if(r.status!=='error'&&/^PUS/i.test(r.docNo||'')&&/^\d{4}-\d{2}-\d{2}$/.test(d))s180DashboardIndex[r.docNo]={date:d,amount:amount};});
    var stamp=JSON.stringify(s180DashboardIndex);if(stamp!==s180DashboardStamp){try{s153Storage.setItem('fc_sales_dashboard_pusula_v1',stamp);s180DashboardStamp=stamp;}catch(e){}}
    Object.values(s180DashboardIndex).forEach(function(x){var y=+String(x.date||'').slice(0,4);if(y&&years.indexOf(y)<0)years.push(y);});years.sort(function(a,b){return b-a;});
    year.innerHTML=years.map(function(y){return '<option value="'+y+'">'+y+'</option>';}).join('');year.value=years.indexOf(+selected)>=0?selected:String(years[0]);
    var data=Array.from({length:12},function(){return{count:0,amount:0};});Object.values(s180DashboardIndex).forEach(function(r){var d=String(r.date||''),m=+d.slice(5,7);if(+d.slice(0,4)===+year.value&&m>=1&&m<=12){data[m-1].count++;data[m-1].amount+=Number(r.amount)||0;}});
    var latest=data.reduce(function(a,x,i){return x.count?i:a;},-1),month=s184Month===null?(latest>=0?latest:new Date().getMonth()):s184Month,current=data[month],previous=month>0?data[month-1]:null;if(month===0){var prior=Object.values(s180DashboardIndex).filter(function(x){return String(x.date||'').slice(0,7)===(+year.value-1)+'-12';});if(prior.length)previous={count:prior.length,amount:prior.reduce(function(a,x){return a+(Number(x.amount)||0);},0)};}var delta=previous&&previous.count?((current.count-previous.count)/previous.count*100):null,amountDelta=previous&&previous.amount?((current.amount-previous.amount)/previous.amount*100):null;
    var ready=state.records.filter(function(r){return r.status==='ready';}).length,review=state.records.filter(function(r){return r.status==='review';}).length,errors=state.records.filter(function(r){return r.status==='error';}).length;
    var yearly=data.reduce(function(a,x){a.count+=x.count;a.amount+=x.amount;return a;},{count:0,amount:0}),max=Math.max.apply(null,data.map(function(x){return x.count;}).concat([1]));
    document.getElementById('s184PeriodTitle').textContent=MONTH_NAMES[month]+' '+year.value;document.getElementById('s184YearSummary').textContent=year.value+' toplamı · '+yearly.count+' fatura · '+money(yearly.amount)+' ₺';
    document.getElementById('s180Cards').innerHTML=[['Dönem faturaları',current.count,'blue'],['Dönem tutarı',money(current.amount)+' ₺','purple'],['Adet değişimi · önceki ay',delta===null?'—':(delta>0?'+':'')+delta.toLocaleString('tr-TR',{maximumFractionDigits:1})+'%','cyan'],['Tutar değişimi · önceki ay',amountDelta===null?'—':(amountDelta>0?'+':'')+amountDelta.toLocaleString('tr-TR',{maximumFractionDigits:1})+'%','cyan'],['Listedeki hazır',ready,'green'],['Listedeki kontrol',review,'amber'],['Listedeki hata',errors,'red']].map(function(x){return '<div class="s180-card '+x[2]+'"><span>'+x[0]+'</span><strong>'+x[1]+'</strong></div>';}).join('');
    var colors=['#58aaff','#ab8cff','#f08baf','#ff9b69','#f2c45e','#62d995','#41d9d0','#58bbf0','#9e9afb','#e58dc8','#f18d7f','#e6b05b'];
    document.getElementById('s180Months').innerHTML=data.map(function(x,i){return '<button type="button" class="s180-month'+(i===month?' current':'')+'" data-s184-month="'+i+'" aria-pressed="'+(i===month?'true':'false')+'" style="--month-color:'+colors[i]+'" title="'+MONTH_NAMES[i]+' '+year.value+': '+x.count+' fatura, '+money(x.amount)+' ₺"><span>'+MONTH_NAMES[i]+'</span><b>'+x.count+'</b><span class="s184-track"><i style="width:'+(x.count?Math.max(8,x.count/max*100):0)+'%"></i></span><small>'+money(x.amount)+' ₺</small></button>';}).join('');
  }
  document.getElementById('s180PreviewPaper').classList.add('s183-blank');
  var s180Render=render;render=function(){s180Render();s180RenderDashboard();if(activeCompany==='PUSULA')s181UpdateStatus();};
  var s180Style=document.createElement('style');s180Style.textContent=`
  #page-satis:not(.s180-pusula) .s180-dashboard{display:none}
  #page-satis.s180-pusula{--sbg:#081524;--spanel:#10243a;--sborder:#28445e;--stext:#edf6ff;--smuted:#9bb0c5;color:var(--stext)}
  #page-satis.s180-pusula.s180-light{--sbg:#f3f7fb;--spanel:#fff;--sborder:#cddae7;--stext:#162b40;--smuted:#586e83}
  #page-satis.s180-pusula .page-head h1,#page-satis.s180-pusula h2,#page-satis.s180-pusula h3{color:var(--stext)}
  #page-satis.s180-pusula .sales-shell{background:var(--sbg);border:1px solid var(--sborder);border-radius:20px;overflow:hidden}
  #page-satis.s180-pusula .s79-top,#page-satis.s180-pusula .s79-actions,#page-satis.s180-pusula .s79-toolbar,#page-satis.s180-pusula .s79-list{background:var(--sbg);color:var(--stext)}
  #page-satis.s180-pusula .s79-top{background:linear-gradient(115deg,#0b1d34,#133a56);padding:24px}
  #page-satis.s180-pusula .s79-top h2{color:#fff}
  #page-satis.s180-pusula .s180-dashboard{padding:24px;background:var(--sbg);color:var(--stext)}
  #page-satis.s180-pusula .s180-dash-head{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}
  #page-satis.s180-pusula .s180-dash-head h3{margin:5px 0;font-size:20px}#page-satis.s180-pusula .s180-dash-head p{margin:0;color:var(--smuted);font-size:12px}
  #page-satis.s180-pusula .s180-kicker{font-size:10px;letter-spacing:.14em;color:#20c5e6;font-weight:700}
  #page-satis.s180-pusula .s180-cards{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:10px;margin:18px 0}
  #page-satis.s180-pusula .s180-card{padding:15px;border-radius:13px;border:1px solid var(--sborder);background:var(--spanel);min-width:0;border-top:3px solid #39bdf4}
  #page-satis.s180-pusula .s180-card.green{border-top-color:#27d6a0}#page-satis.s180-pusula .s180-card.amber{border-top-color:#ffbd4b}#page-satis.s180-pusula .s180-card.red{border-top-color:#ff6d77}#page-satis.s180-pusula .s180-card.purple{border-top-color:#a98cff}#page-satis.s180-pusula .s180-card.cyan{border-top-color:#2ce0de}
  #page-satis.s180-pusula .s180-card span,#page-satis.s180-pusula .s180-card strong{display:block}#page-satis.s180-pusula .s180-card span{font-size:11px;color:var(--smuted)}#page-satis.s180-pusula .s180-card strong{margin-top:9px;font-size:21px;overflow-wrap:anywhere}
  #page-satis.s180-pusula .s180-months{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:5px}#page-satis.s180-pusula .s180-month{background:var(--spanel);border:1px solid var(--sborder);border-radius:9px;padding:8px 4px;text-align:center;min-width:0}#page-satis.s180-pusula .s180-month.current{border-color:#20c5e6;box-shadow:0 0 14px #20c5e633}
  #page-satis.s180-pusula .s180-month span,#page-satis.s180-pusula .s180-month b,#page-satis.s180-pusula .s180-month small{display:block}#page-satis.s180-pusula .s180-month span,#page-satis.s180-pusula .s180-month small{font-size:10px;color:var(--smuted);overflow-wrap:anywhere}#page-satis.s180-pusula .s180-month b{font-size:16px;margin:4px 0}
  #page-satis.s180-pusula .s79-card,#page-satis.s180-pusula .s79-detail,#page-satis.s180-pusula .s79-line,#page-satis.s180-pusula .s79-empty{background:var(--spanel);color:var(--stext);border-color:var(--sborder)}
  #page-satis.s180-pusula .s79-card label,#page-satis.s180-pusula .s79-card small{color:var(--smuted)}#page-satis.s180-pusula .s79-card input{background:var(--sbg);color:var(--stext);border-color:var(--sborder)}#page-satis.s180-pusula .s90-issue input{border-color:#ff9961;box-shadow:0 0 0 2px #ff996133}
  #page-satis.s180-pusula .s180-memory-actions{display:flex;gap:8px;grid-column:1/-1;flex-wrap:wrap}#page-satis.s180-pusula .s180-memory-save:not(:disabled){background:#0c9974;color:white;box-shadow:0 0 14px #0c997466}#page-satis.s180-pusula .s180-memory-actions button:disabled{opacity:.4}
  #page-satis.s180-pusula #s79ClearBtn{background:#76243c;color:#fff;border:1px solid #d47088;box-shadow:0 0 16px #ba3b6266;font-weight:700}#page-satis.s180-pusula #s79ClearBtn:hover{background:#90314e;box-shadow:0 0 22px #d4547a88}#page-satis.s180-pusula #s79ClearBtn:disabled{opacity:.55;box-shadow:none}
  #page-satis.s180-pusula .s79-actions{display:flex;gap:16px;align-items:stretch;padding:20px 24px;border-color:var(--sborder)}
  #page-satis.s180-pusula .s183-uploads{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;width:100%;order:-2}
  #page-satis.s180-pusula #s79Drop,#page-satis.s180-pusula .s181-upload{width:100%;min-width:0;min-height:185px;margin:0;padding:19px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:5px;border:1px dashed #3c7292;border-radius:15px;background:linear-gradient(145deg,#102b40,#102239);color:#e6f6ff;transition:border-color .15s,box-shadow .15s}
  #page-satis.s180-pusula .s181-upload{border-color:#4d8b75;background:linear-gradient(145deg,#102d32,#10283a)}#page-satis.s180-pusula #s79Drop:hover,#page-satis.s180-pusula #s79Drop.drag{border-color:#50c9fa;box-shadow:0 0 20px #22baf12a}#page-satis.s180-pusula .s181-upload:hover,#page-satis.s180-pusula .s181-upload.drag{border-color:#59e4ad;box-shadow:0 0 20px #2cdb9a28}
  #page-satis.s180-pusula .s183-upload-icon{display:grid;place-items:center;width:38px;height:38px;margin:0 0 3px;border-radius:11px;color:#56ceff;background:#1b5172;box-shadow:0 0 16px #32baff30}#page-satis.s180-pusula .s183-pdf-icon{color:#65e7ba;background:#175145;box-shadow:0 0 16px #36db9b30}#page-satis.s180-pusula .s183-upload-icon svg{width:22px;height:22px}
  #page-satis.s180-pusula #s79Drop strong,#page-satis.s180-pusula .s181-upload strong{font-size:14px;line-height:1.2;color:#effaff}#page-satis.s180-pusula #s79Drop span:not(.s183-upload-icon):not(.s183-upload-action),#page-satis.s180-pusula .s183-upload-hint{font-size:11px;line-height:1.3;color:#b1c7d9;margin:0}#page-satis.s180-pusula .s183-upload-action,#page-satis.s180-pusula #s181Upload{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:30px;margin:4px 0 0;padding:6px 13px;border:1px solid #4783a4;border-radius:8px;background:#183e59;color:#e9f8ff;font-size:11px;font-weight:700}#page-satis.s180-pusula #s181Upload{background:#174a40;border-color:#3d8e73;color:#e7fff5}#page-satis.s180-pusula #s181Status{font-size:10px;line-height:1.25;color:#a6cabd}
  #page-satis.s180-pusula .s157-upload-search{order:-1;flex:0 0 100%;gap:10px;align-items:center}#page-satis.s180-pusula .s156-searchbar{flex:1 1 330px;width:auto}#page-satis.s180-pusula #s156Search{flex:1 1 auto;width:auto;min-width:0}#page-satis.s180-pusula .s79-action-buttons{gap:9px;flex-wrap:wrap}
  #page-satis.s180-pusula.s180-light #s79Drop,#page-satis.s180-pusula.s180-light .s181-upload{background:#f0f7fc;color:#18334a;border-color:#9bbbd0}#page-satis.s180-pusula.s180-light .s181-upload{background:#eef9f4;border-color:#92c6ae}#page-satis.s180-pusula.s180-light #s79Drop strong,#page-satis.s180-pusula.s180-light .s181-upload strong{color:#153449}#page-satis.s180-pusula.s180-light #s79Drop span:not(.s183-upload-icon):not(.s183-upload-action),#page-satis.s180-pusula.s180-light .s183-upload-hint,#page-satis.s180-pusula.s180-light #s181Status{color:#546f7f}
  #page-satis.s180-pusula .s180-columns{grid-template-columns:minmax(0,1fr) minmax(350px,32%);align-items:stretch;gap:14px}#page-satis.s180-pusula .s180-preview{height:100%;box-sizing:border-box}#page-satis.s180-pusula .s79-list .s79-empty{min-height:460px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;color:var(--smuted);background:var(--spanel)}
  #page-satis.s180-pusula .s79-summary{grid-template-columns:minmax(150px,1.7fr) minmax(72px,.7fr) minmax(80px,.8fr) minmax(42px,.45fr) auto auto;gap:8px}#page-satis.s180-pusula .s79-title strong,#page-satis.s180-pusula .s79-cell b,#page-satis.s180-pusula .s79-row-head b{color:var(--stext)}#page-satis.s180-pusula .s79-line{grid-template-columns:repeat(3,minmax(0,1fr))}#page-satis.s180-pusula .s79-line>div{min-width:0}#page-satis.s180-pusula .s150-master,#page-satis.s180-pusula .s150-gl{grid-column:auto}
  @media(max-width:1100px){#page-satis.s180-pusula .s180-columns{grid-template-columns:minmax(0,1fr)}#page-satis.s180-pusula .s79-list .s79-empty{min-height:180px}#page-satis.s180-pusula .s79-summary{grid-template-columns:minmax(120px,1fr) repeat(2,minmax(65px,auto)) auto auto}}
  @media(max-width:600px){#page-satis.s180-pusula .s79-actions{padding:15px;gap:12px}#page-satis.s180-pusula .s183-uploads{gap:8px}#page-satis.s180-pusula #s79Drop,#page-satis.s180-pusula .s181-upload{min-height:170px;padding:10px 7px}#page-satis.s180-pusula #s79Drop strong,#page-satis.s180-pusula .s181-upload strong{font-size:12px}#page-satis.s180-pusula .s183-upload-hint,#page-satis.s180-pusula #s79Drop span:not(.s183-upload-icon):not(.s183-upload-action){font-size:10px}#page-satis.s180-pusula .s157-upload-search{flex-wrap:wrap}#page-satis.s180-pusula .s156-searchbar{flex:1 1 100%}#page-satis.s180-pusula .s79-line{grid-template-columns:repeat(2,minmax(0,1fr))}#page-satis.s180-pusula .s79-summary{grid-template-columns:minmax(0,1fr) auto auto}#page-satis.s180-pusula .s79-summary .s79-cell{display:none}}
  #page-satis:not(.s180-pusula) .s180-import{display:none}#page-satis.s180-pusula .s180-import{display:flex;align-items:center;gap:10px;flex-wrap:wrap;color:var(--smuted);font-size:12px;width:100%;margin-top:12px}
  #page-satis:not(.s180-pusula) .s181-upload{display:none}#page-satis.s180-pusula .s181-upload{display:flex;align-items:center;gap:10px;flex-wrap:wrap;width:100%;padding:10px;border:1px dashed var(--sborder);border-radius:10px;color:var(--smuted);font-size:12px;box-sizing:border-box}#page-satis.s180-pusula .s181-upload.drag{border-color:#27d6a0;background:#27d6a020}
  #page-satis .s180-columns{display:block}#page-satis .s180-preview{display:none}#page-satis.s180-pusula .s180-columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,340px);gap:14px;align-items:start;padding:0 18px 18px}#page-satis.s180-pusula .s180-columns .s79-list{min-width:0;padding:0}#page-satis.s180-pusula .s180-preview{display:block;border:1px solid var(--sborder);background:var(--spanel);border-radius:14px;padding:13px;min-width:0;color:var(--stext)}
  #page-satis.s180-pusula .s180-preview-title{display:flex;justify-content:space-between;gap:8px;font-size:12px;margin-bottom:10px}#page-satis.s180-pusula .s180-preview-title span,#page-satis.s180-pusula .s180-preview small{color:var(--smuted);font-size:10px}#page-satis.s180-pusula .s180-preview-stage{height:460px;overflow:auto;background:#dae1e7;border-radius:6px;cursor:text}#page-satis.s180-pusula .s180-preview-stage.hand{cursor:grab;user-select:none;touch-action:none}#page-satis.s180-pusula .s180-preview-paper{box-sizing:border-box;background:white;color:#162334;width:100%;min-height:460px;padding:20px;font-size:11px;line-height:1.5;user-select:text}#page-satis.s180-pusula .s180-preview-paper h3{color:#162334;font-size:17px}#page-satis.s180-pusula .s180-preview-paper table{width:100%;border-collapse:collapse}#page-satis.s180-pusula .s180-preview-paper td,#page-satis.s180-pusula .s180-preview-paper th{border:1px solid #aebac6;padding:5px;text-align:left}#page-satis.s180-pusula .s180-paper-total{text-align:right}#page-satis.s180-pusula .s180-preview-tools{display:flex;align-items:center;justify-content:center;gap:5px;margin:10px 0}#page-satis.s180-pusula .s180-preview-tools button{padding:6px 8px}#page-satis.s180-pusula .s180-preview-tools [aria-pressed=true]{background:#087cac;color:white}
  #page-satis.s180-pusula .s180-preview-paper.s181-pdf-paper{padding:0;min-height:0;background:transparent}#page-satis .s181-pdf-sheet{position:relative;margin:0 auto 8px;overflow:hidden;background:#fff}#page-satis .s181-pdf-sheet canvas{display:block}#page-satis .s181-pdf-text{position:absolute;inset:0;overflow:hidden;line-height:1;text-align:initial;text-size-adjust:none;forced-color-adjust:none}#page-satis .s181-pdf-text span,#page-satis .s181-pdf-text br{position:absolute;color:transparent;white-space:pre;cursor:text;transform-origin:0 0;user-select:text;-webkit-user-select:text}#page-satis .s181-pdf-text ::selection{background:rgba(30,120,230,.35);color:transparent}#page-satis .s180-preview-stage.hand .s181-pdf-text{pointer-events:none;user-select:none}
  @media(max-width:1100px){#page-satis.s180-pusula .s180-columns{grid-template-columns:minmax(0,1fr)}#page-satis.s180-pusula .s180-preview{order:-1}#page-satis.s180-pusula .s180-preview-stage{height:350px}}
  body:has(#page-satis.s180-pusula:not(.s180-light)[style*="display: block"]){background:#081426}
  #page-satis.s180-pusula:not(.s180-light) .page-head h1{color:#edf6ff}
  #page-satis.s180-pusula.s180-light .page-head h1{color:#162b40}#page-satis.s180-pusula .s79-top h2{color:#fff}
  @media(max-width:1100px){#page-satis.s180-pusula .s180-cards{grid-template-columns:repeat(3,minmax(0,1fr))}#page-satis.s180-pusula .s180-months{grid-template-columns:repeat(6,minmax(0,1fr))}}
  @media(max-width:600px){#page-satis.s180-pusula .s180-dashboard{padding:15px}#page-satis.s180-pusula .s180-cards{grid-template-columns:repeat(2,minmax(0,1fr))}#page-satis.s180-pusula .s180-months{grid-template-columns:repeat(3,minmax(0,1fr))}}
  #page-satis.s180-pusula .s183-uploads .s181-upload{display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:5px;width:100%;min-height:185px;padding:19px}
  #page-satis.s180-pusula .s180-columns{grid-template-columns:minmax(0,1fr) minmax(350px,32%);align-items:stretch}#page-satis.s180-pusula .s180-preview{position:relative;top:auto;width:100%;max-width:none;height:100%;box-sizing:border-box}#page-satis.s180-pusula .s79-list .s79-empty{height:100%}
  #page-satis.s180-pusula .s180-preview-paper.s183-blank{display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;background:#e9f0f5;color:#486276;padding:25px}#page-satis.s180-pusula .s180-preview-paper.s183-blank::before{content:'▤';display:grid;place-items:center;width:50px;height:50px;border-radius:15px;margin-bottom:12px;background:#d4e4ed;color:#257ca0;font-size:25px}#page-satis.s180-pusula .s180-preview-paper.s183-blank p{max-width:190px;line-height:1.5}
  @media(max-width:1100px){#page-satis.s180-pusula .s180-columns{grid-template-columns:minmax(0,1fr)}}
  @media(max-width:600px){#page-satis.s180-pusula .s183-uploads .s181-upload{min-height:170px;padding:10px 7px}}
  /* Satış özeti ve araçlar yalnızca Pusula ekranında yenilenir. */
  #page-satis.s180-pusula .s79-top{display:none}#page-satis.s180-pusula .s180-dashboard{padding:25px 26px 24px;border-bottom:1px solid var(--sborder)}
  #page-satis.s180-pusula .s184-dashboard-tools{display:flex;align-items:stretch;gap:8px}#page-satis.s180-pusula .s184-year-picker{display:flex;align-items:center;gap:9px;padding:7px 12px;border:1px solid #385d78;border-radius:10px;background:var(--spanel);color:var(--smuted);font-size:11px;font-weight:700}
  #page-satis.s180-pusula #s180Year{appearance:none;min-width:74px;padding:4px 18px 4px 2px;border:0;outline:0;background:transparent;color:var(--stext);font-family:inherit;font-size:15px;font-weight:700;cursor:pointer;background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(135deg,currentColor 50%,transparent 50%);background-position:calc(100% - 7px) 50%,calc(100% - 3px) 50%;background-size:4px 4px;background-repeat:no-repeat}#page-satis.s180-pusula #s180Year option{color:#142d43;background:#fff}#page-satis.s180-pusula #s180Year:focus-visible{outline:2px solid #4fbeed;outline-offset:3px}
  #page-satis.s180-pusula #s180Theme{background:var(--spanel);color:var(--stext);border-color:var(--sborder)}#page-satis.s180-pusula .s184-period-head{display:flex;justify-content:space-between;align-items:end;gap:8px;flex-wrap:wrap;margin-top:24px}#page-satis.s180-pusula .s184-period-head span{display:block;font-size:10px;font-weight:700;letter-spacing:.12em;color:var(--smuted)}#page-satis.s180-pusula .s184-period-head strong{display:block;margin-top:4px;font-size:18px;color:var(--stext)}#page-satis.s180-pusula .s184-period-head p{margin:0;color:var(--smuted);font-size:11px}
  #page-satis.s180-pusula .s180-cards{margin:12px 0 24px}#page-satis.s180-pusula .s184-chart-head{display:flex;align-items:end;justify-content:space-between;gap:8px;margin-bottom:10px}#page-satis.s180-pusula .s184-chart-head h4{margin:0;color:var(--stext);font-size:14px}#page-satis.s180-pusula .s184-chart-head p{margin:4px 0 0;color:var(--smuted);font-size:11px}#page-satis.s180-pusula .s184-chart-head>span{color:var(--smuted);font-size:10px}
  #page-satis.s180-pusula .s180-months{grid-template-columns:repeat(6,minmax(0,1fr));gap:8px}#page-satis.s180-pusula .s180-month{appearance:none;text-align:left;display:flex;flex-direction:column;align-items:stretch;gap:5px;padding:10px 11px;min-height:94px;font-family:inherit;color:var(--stext);border:1px solid var(--sborder);border-top:3px solid var(--month-color);background:var(--spanel);border-radius:10px;cursor:pointer;transition:transform .15s,border-color .15s,box-shadow .15s}
  #page-satis.s180-pusula .s180-month:hover,#page-satis.s180-pusula .s180-month:focus-visible,#page-satis.s180-pusula .s180-month.current{border-color:var(--month-color);box-shadow:0 0 16px color-mix(in srgb,var(--month-color) 36%,transparent);outline:none}#page-satis.s180-pusula .s180-month:hover{transform:translateY(-2px)}#page-satis.s180-pusula .s180-month>span:first-child{color:var(--stext);font-size:11px;font-weight:700}#page-satis.s180-pusula .s180-month b{margin:0;color:var(--month-color);font-size:20px;line-height:1}#page-satis.s180-pusula .s180-month small{color:var(--smuted);font-size:10px}#page-satis.s180-pusula .s184-track{height:4px;overflow:hidden;border-radius:8px;background:#7891a433}#page-satis.s180-pusula .s184-track i{display:block;height:100%;border-radius:8px;background:var(--month-color)}
  #page-satis.s180-pusula .s157-upload-search{justify-content:space-between}#page-satis.s180-pusula .s156-searchbar{flex:0 1 370px;max-width:370px}#page-satis.s180-pusula #s156Search{width:100%;min-width:0}#page-satis.s180-pusula .s157-upload-search>.s156-save-all{display:none}
  #page-satis.s180-pusula .s151-legend{border:0;background:transparent}#page-satis.s180-pusula .s152-total{background:var(--spanel);border-color:var(--sborder);color:var(--stext)}#page-satis.s180-pusula .s79-toolbar{border-color:var(--sborder)}
  #page-satis.s180-pusula:not(.s180-light) #s156Search{background:#10243a;border-color:#385d78;color:#edf6ff}#page-satis.s180-pusula:not(.s180-light) #s156Search::placeholder{color:#9bb0c5}#page-satis.s180-pusula:not(.s180-light) .s156-searchbar .s79-btn,#page-satis.s180-pusula:not(.s180-light) #s180ImportButton,#page-satis.s180-pusula:not(.s180-light) #s148Sort{background:#142d43;border-color:#385d78;color:#edf6ff}
  #page-satis.s180-pusula .s152-issue-button{border-radius:8px;min-height:34px}#page-satis.s180-pusula .s152-issue-button:disabled{opacity:.72}
  @media(max-width:1100px){#page-satis.s180-pusula .s180-months{grid-template-columns:repeat(4,minmax(0,1fr))}}
  @media(max-width:600px){#page-satis.s180-pusula .s180-dashboard{padding:18px 15px}#page-satis.s180-pusula .s180-months{grid-template-columns:repeat(2,minmax(0,1fr))}#page-satis.s180-pusula .s180-month{min-height:88px}#page-satis.s180-pusula .s156-searchbar{flex:1 1 100%;max-width:none}#page-satis.s180-pusula .s184-period-head p{flex-basis:100%}}
  @media(prefers-reduced-motion:reduce){#page-satis.s180-pusula .s180-month{transition:none}#page-satis.s180-pusula .s180-month:hover{transform:none}}
  #page-satis.s180-pusula .s185-overview{display:grid;grid-template-columns:minmax(130px,1fr) minmax(0,3fr);gap:10px;align-items:start;margin-top:10px}#page-satis.s180-pusula .s185-pairs{display:grid;gap:9px;min-width:0}#page-satis.s180-pusula .s185-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}#page-satis.s180-pusula .s185-value{min-width:0}#page-satis.s180-pusula .s185-value>span{display:block;margin-bottom:4px;color:var(--smuted);font-size:8.5px;font-weight:800;text-transform:uppercase;letter-spacing:.04em}#page-satis.s180-pusula .s185-value>div{box-sizing:border-box;min-height:32px;padding:8px;border:1px solid var(--sborder);border-radius:7px;background:var(--sbg);color:var(--stext);font-size:11px;line-height:1.35;overflow-wrap:anywhere}#page-satis.s180-pusula .s185-value.s185-missing>div{border-color:#ff9961;box-shadow:0 0 0 2px #ff996133}#page-satis.s180-pusula .s185-empty{color:var(--smuted);font-size:11px}#page-satis.s180-pusula .s185-tax{max-width:240px;margin:0 0 10px}
  @media(max-width:600px){#page-satis.s180-pusula .s185-overview{grid-template-columns:minmax(0,1fr)}#page-satis.s180-pusula .s185-pair{gap:7px}#page-satis.s180-pusula .s185-value>div{font-size:11px}}
  `;document.head.appendChild(s180Style);
  s156LoadWork();s156Ready=true;s156SavedStamp=s153Storage.getItem('fc156_file_stamp')||s156Stamp(s156FileValues());
  s156RenderCompanyButtons();switchSalesCompany(activeCompany);
  if(window.addEventListener)window.addEventListener('pagehide',s156Persist);

})();
