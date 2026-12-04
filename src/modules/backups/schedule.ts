export function nextBackupTime(now:Date,hour:number){
 if(!Number.isInteger(hour)||hour<0||hour>23)throw Error("Hora de respaldo inválida.");
 const rd=new Date(now.getTime()-4*3600000),next=new Date(Date.UTC(rd.getUTCFullYear(),rd.getUTCMonth(),rd.getUTCDate(),hour+4));
 if(next.getTime()<=now.getTime())next.setUTCDate(next.getUTCDate()+1);return next;
}
