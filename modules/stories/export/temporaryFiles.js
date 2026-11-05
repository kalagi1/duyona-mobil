import { PhotoExportError } from './adapter.js';
export function createExportFileScope(files,root,id){
  if(!root||!/^[a-zA-Z0-9_-]+$/.test(id))throw new PhotoExportError('TEMP_ROOT','Geçici dosya alanı hazırlanamadı.');
  const directory=`${root.replace(/\/$/,'')}/${id}/`,tracked=new Map();
  return {
    directory,
    async prepare(){await files.makeDirectoryAsync(directory,{intermediates:true});},
    path(name){if(!/^[a-zA-Z0-9_.-]+$/.test(name)||name==='.'||name==='..')throw new PhotoExportError('TEMP_PATH','Geçici dosya adı geçersiz.');return directory+name;},
    track(uri,release){tracked.set(uri,release||(()=>files.deleteAsync(uri,{idempotent:true})));return uri;},
    async cleanup(){const errors=[];for(const [uri,release]of tracked){try{await release();}catch{errors.push(uri);}}tracked.clear();try{await files.deleteAsync(directory,{idempotent:true});}catch{errors.push(directory);}return errors;},
  };
}
