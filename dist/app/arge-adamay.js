/* Proje Adam/Ay çalışma kitabını seçili döneme göre düzenler. */
(function (global) {
  'use strict';
  const months = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
  const normalize = value => String(value || '').trim().toLocaleUpperCase('tr-TR');
  function extract(book, month, XLSX) {
    const name = book.SheetNames.find(n => normalize(n) === 'ADAMAY') || (book.SheetNames.length === 1 ? book.SheetNames[0] : null);
    if (!name || !book.Sheets[name]) throw Error('AdamAy sayfası bulunamadı.');
    const sheet = book.Sheets[name];
    const rows = XLSX.utils.sheet_to_json(sheet, {header:1, raw:true, defval:null, blankrows:true});
    const header = rows[0] || [], projects = rows[1] || [];
    const positions = [];
    header.forEach((value, col) => { const index = months.findIndex(m => normalize(value) === normalize(m)); if (index >= 0) positions.push({index, col}); });
    const matches = positions.filter(p => p.index === month - 1);
    if (matches.length !== 1) throw Error('Seçilen ay Excel’de açık ve tek bir başlık olarak bulunamadı.');
    const start = matches[0].col;
    const next = positions.filter(p => p.col > start).sort((a,b) => a.col-b.col)[0];
    const end = next ? next.col : projects.length;
    const columns = [];
    for (let col = start; col < end; col++) {
      const title = String(projects[col] || '').trim();
      if (!title) {
        if (next || projects.slice(col + 1, end).some(Boolean)) throw Error('Proje başlıklarında boş sütun var; dosyayı kontrol et.');
        break;
      }
      columns.push({col, title});
    }
    if (!columns.length) throw Error('Seçilen ayda proje başlığı bulunamadı.');
    const people = [];
    for (let r = 2; r < rows.length; r++) {
      const row = rows[r] || [], person = String(row[1] || '').trim();
      if (normalize(person).replace(/\s/g,'').startsWith('TOPLAMADAM/AY')) break;
      if (!person) {
        if (columns.some(({col}) => row[col] != null && row[col] !== '')) throw Error(`${r+1}. satırda adı olmayan dağılım var.`);
        continue;
      }
      const values = columns.map(({col}) => {
        const cell = sheet[XLSX.utils.encode_cell({r,c:col})];
        const value = row[col];
        if (cell?.f && (value === null || value === undefined || value === '')) throw Error(`${r+1}. satırdaki formülün hesaplanmış değeri yok; Excel’de kaydedip tekrar yükle.`);
        if (value === null || value === undefined || value === '') return null;
        if (typeof value !== 'number' || !Number.isFinite(value)) throw Error(`${r+1}. satırda sayısal olmayan proje dağılımı var.`);
        return value;
      });
      // Ham dosyada dönem dışındaki personel, ilgili ayın proje hücrelerinde boyalıdır.
      const marked = columns.some(({col}) => {
        const fill = sheet[XLSX.utils.encode_cell({r,c:col})]?.s;
        if (fill?.patternType !== 'solid' || !fill.fgColor) return false;
        const color = fill.fgColor;
        return !(color.rgb && /^(?:FF)?FFFFFF$/i.test(color.rgb));
      });
      people.push({number:row[0] ?? people.length + 1, name:person, values, marked});
    }
    if (!people.length) throw Error('Personel satırları bulunamadı.');
    return {titles:columns.map(c => c.title), people};
  }
  async function make(data, year, month, ExcelJS) {
    const wb = new ExcelJS.Workbook(), sheet = wb.addWorksheet('AdamAy');
    const last = data.titles.length + 2, bottom = data.people.length + 2, totalRow = bottom + 1;
    sheet.columns = [{width:5},{width:28.5},...data.titles.map(() => ({width:16.33}))];
    sheet.getRow(1).height = 47; sheet.getRow(2).height = 298;
    sheet.mergeCells(1,1,2,2); sheet.getCell('A1').value = `AR-GE ${year}`;
    if (last > 3) sheet.mergeCells(1,3,1,last);
    const heading = sheet.getCell('C1'); heading.value = months[month-1].toLocaleUpperCase('tr-TR');
    for (const cell of [sheet.getCell('A1'), heading]) { cell.font = {name:'Calibri',size:25,bold:true}; cell.alignment = {horizontal:'center',vertical:'middle',wrapText:true}; }
    sheet.getCell('A1').alignment = {horizontal:'center',vertical:'middle',wrapText:true,textRotation:45};
    heading.font = {name:'Calibri',size:25,bold:true,color:{theme:0}};
    heading.fill = {type:'pattern',pattern:'solid',fgColor:{theme:3,tint:-0.249977111117893}};
    const colors = [{theme:9},{theme:2},{theme:7},{theme:4,tint:0.3999755851924192},{theme:5},{theme:6}];
    const thick = {style:'thick'}, thin = {style:'thin'};
    data.titles.forEach((title,i) => {
      const c = sheet.getCell(2,i+3); c.value = title; c.font = {name:'Calibri',size:12}; c.fill = {type:'pattern',pattern:'solid',fgColor:colors[i % colors.length]};
      c.alignment = {horizontal:'center',vertical:'middle',textRotation:90,wrapText:true}; c.border = {left:thick,right:thick,top:thick};
    });
    data.people.forEach((person,i) => {
      const row = sheet.getRow(i+3); row.height = 16; row.getCell(1).value = person.number; row.getCell(2).value = person.name;
      row.getCell(1).border = {left:thick}; row.getCell(2).font = {name:'Calibri',size:12}; row.getCell(2).border = {left:thin,top:thin,bottom:thin};
      person.values.forEach((value,j) => { const c=row.getCell(j+3); c.value=value; c.font={name:'Calibri',size:12}; c.alignment={horizontal:'center',vertical:'middle'}; c.numFmt='0.0'; c.border={left:thick,right:thick,top:thin,bottom:thin}; });
      if (person.marked) {
        for (let col=1; col<=last; col++) { const cell = row.getCell(col); cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FFFF2F92'}}; cell.font = {...cell.font,color:{theme:0}}; }
      }
    });
    const total = sheet.getRow(totalRow); total.height=26; total.getCell(2).value='Toplam Adam/Ay'; total.getCell(2).font={name:'Calibri',size:12,bold:true}; total.getCell(2).border={left:thin,top:thick,bottom:thick};
    data.titles.forEach((_,i) => { const c=total.getCell(i+3), col=c.address.replace(/[0-9]/g,''); const sum=data.people.reduce((n,p)=>n+(p.values[i] || 0),0); c.value={formula:`SUM(${col}3:${col}${bottom})`,result:sum}; c.font={name:'Calibri',size:12,bold:true}; c.alignment={horizontal:'center',vertical:'middle'}; c.numFmt='0.0'; c.border={left:thick,right:thick,top:thick,bottom:thick}; });
    sheet.views = [{state:'frozen',ySplit:2}];
    return wb.xlsx.writeBuffer();
  }
  global.SWArgeAdamAy = {extract, make};
})(typeof window === 'undefined' ? globalThis : window);
