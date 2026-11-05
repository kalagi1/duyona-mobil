export function storyDateKey(value) {
  if(value==null||value==='')return '';
  const date=new Date(value);
  if(Number.isNaN(date.getTime()))return '';
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export function storyMonthCells(year,month) {
  const offset=(new Date(year,month,1).getDay()+6)%7;
  return [...Array(offset).fill(null),...Array.from({length:new Date(year,month+1,0).getDate()},(_,i)=>({day:i+1,key:storyDateKey(new Date(year,month,i+1))}))];
}
export const storyLibraryPreview=item=>item?.coverUri||item?.cover_url||item?.videoExport?.coverUri||item?.photoExport?.uri||item?.media?.coverUri||(item?.media?.type==='image'?item.media.uri:null)||item?.previewUri||null;
export function storiesOnDate(items,key) {return items.filter(item=>storyDateKey(item.created_at||item.createdAt||item.updatedAt)===key);}
