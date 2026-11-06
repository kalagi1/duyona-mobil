import { avatarFields, type AvatarFields } from '../core/user';
export type WidgetAnswer = {optionId:string}|{text:string}|{value:number};
export type WidgetState = {story_id:number;sticker_id:string;kind:string;server_now:string;active:boolean;can_respond:boolean;mine:WidgetAnswer|null;count:number|null;options?:Record<string,number>;average?:number|null;responses?:{id:number;user:({id:number;name:string;username:string|null}&AvatarFields)|null;answer:WidgetAnswer;created_at:string}[];next_cursor?:number|null};
export function parseWidgetState(data:any,storyId:number,stickerId:string): WidgetState {
 if(data?.story_id!==storyId||data.sticker_id!==stickerId||!['poll','question','slider','countdown'].includes(data.kind)||!Number.isFinite(Date.parse(data.server_now))||typeof data.active!=='boolean'||typeof data.can_respond!=='boolean'||data.count!==null&&(!Number.isSafeInteger(data.count)||data.count<0)||data.mine!==null&&!validAnswer(data.kind,data.mine))throw Error('Sticker yanıtı doğrulanamadı.');
 if(data.options!==undefined&&(typeof data.options!=='object'||data.options===null||Array.isArray(data.options)&&data.options.length>0||Object.values(data.options).some(n=>!Number.isSafeInteger(n)||Number(n)<0)))throw Error('Anket sonucu geçersiz.');
 if(data.average!==undefined&&data.average!==null&&(!Number.isFinite(Number(data.average))||Number(data.average)<0||Number(data.average)>1))throw Error('Kaydırıcı sonucu geçersiz.');
 if(data.responses!==undefined&&(!Array.isArray(data.responses)||data.responses.length>50||data.responses.some((r:any)=>!Number.isSafeInteger(r.id)||r.id<=0||!validAnswer(data.kind,r.answer)||!Number.isFinite(Date.parse(r.created_at))||r.user!==null&&(!Number.isSafeInteger(r.user?.id)||r.user.id<=0||typeof r.user.name!=='string'))))throw Error('Yanıt listesi geçersiz.');
 if(data.next_cursor!==undefined&&data.next_cursor!==null&&(!Number.isSafeInteger(data.next_cursor)||data.next_cursor<=0||!data.responses?.length||data.next_cursor!==data.responses[data.responses.length-1].id))throw Error('Yanıt sayfası geçersiz.');
 if(data.responses&&new Set(data.responses.map((r:any)=>r.id)).size!==data.responses.length)throw Error('Yinelenen yanıt sayfası.');
 return {...data,average:data.average==null?data.average:Number(data.average),...(data.responses===undefined?{}:{responses:data.responses.map((row:any)=>({...row,user:row.user===null?null:{id:row.user.id,name:row.user.name,username:typeof row.user.username==='string'?row.user.username:null,...avatarFields(row.user)}}))})};
}
export function validAnswer(kind:string,answer:any): answer is WidgetAnswer {
 if(!answer||typeof answer!=='object'||Object.keys(answer).length!==1)return false;
 return kind==='poll'?typeof answer.optionId==='string'&&/^[a-z0-9-]{1,40}$/i.test(answer.optionId):kind==='question'?typeof answer.text==='string'&&!!answer.text.trim()&&answer.text.length<=500:kind==='slider'?typeof answer.value==='number'&&Number.isFinite(answer.value)&&answer.value>=0&&answer.value<=1:false;
}
