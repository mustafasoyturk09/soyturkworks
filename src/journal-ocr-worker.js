/* Heroku image invoices: recognition runs locally and never uploads the PDF. */
let engine;
async function initialize(){
  if(engine)return engine;
  importScripts('/expenses/ocr-core.js');
  const mod=await TesseractCore();
  const response=await fetch('/expenses/eng.traineddata');
  if(!response.ok)throw Error('OCR data unavailable');
  mod.FS.writeFile('eng.traineddata',new Uint8Array(await response.arrayBuffer()));
  const api=new mod.TessBaseAPI();
  if(api.Init(null,'eng',1)<0)throw Error('OCR initialization failed');
  return engine={mod,api};
}
self.onmessage=async function(event){
  try{
    const {mod,api}=await initialize();
    mod.FS.writeFile('/input',new Uint8Array(event.data));
    const results=[];
    for(const mode of [3,6]){
      api.SetPageSegMode(mode);
      if(api.SetImageFile(1,0)===1)continue;
      api.Recognize(null);
      results.push({text:api.GetUTF8Text(),confidence:api.MeanTextConf()});
    }
    self.postMessage({results});
  }catch(error){self.postMessage({error:true});}
};
