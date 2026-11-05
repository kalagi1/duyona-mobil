export const MAX_AUTOMATIC_ATTEMPTS=6;
export function retryable(error:any):boolean {
 const status=Number(error?.response?.status);
 return error?.code!=='AUTH_REQUIRED'&&(status===408||status===429||status>=500&&status<=599||!status&&(error?.isAxiosError===true||['ECONNABORTED','ETIMEDOUT','ERR_NETWORK'].includes(error?.code)));
}
export function retryDelay(attempt:number,random=Math.random):number {
 return Math.round(Math.min(120000,2000*2**Math.min(6,Math.max(0,attempt-1)))*(.75+Math.max(0,Math.min(1,random()))*.5));
}
