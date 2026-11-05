import api from '../../../app/src/lib/apiClient';
import {parseWidgetState,type WidgetAnswer} from './widgetState';
const path=(storyId:number,stickerId:string)=>{
 if(!Number.isSafeInteger(storyId)||storyId<=0||!/^[a-z0-9-]{1,100}$/i.test(stickerId))throw Error('Geçersiz sticker.');
 return `/stories/${storyId}/stickers/${encodeURIComponent(stickerId)}`;
};
export async function getWidget(storyId:number,stickerId:string,signal?:AbortSignal,results=false,cursor?:number){
 const {data}=await api.get(path(storyId,stickerId),{signal,timeout:15000,params:results?{results:1,...(cursor?{cursor}:{})}:undefined});return parseWidgetState(data,storyId,stickerId);
}
export async function answerWidget(storyId:number,stickerId:string,answer:WidgetAnswer,signal?:AbortSignal){
 // Natural idempotency key is (authenticated user, story, sticker). The backend
 // returns the existing answer on identical retries and rejects a changed vote.
 const {data}=await api.put(path(storyId,stickerId)+'/answer',{answer},{signal,timeout:20000});return parseWidgetState(data,storyId,stickerId);
}
