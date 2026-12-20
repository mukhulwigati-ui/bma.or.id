'use client';
import {useEffect,useState} from 'react';

const prefix = 'bma-notif-read:';
const change = 'bma:notifications-read';
export const readId = (id:unknown,status:unknown)=>String(id)+':'+String(status);

function readSet(owner:string) {
  const ids=new Set<string>();
  if(!owner) return ids;
  for(const key of [prefix+owner,'bma-notification-read:'+owner]){
    try {
      const stored:unknown=JSON.parse(localStorage.getItem(key)||'[]');
      if(!Array.isArray(stored)) continue;
      for(const item of stored){
        if(typeof item!=='string') continue;
        if(key.startsWith(prefix)) ids.add(item);
        else {
          try {
            const pair=JSON.parse(item);
            if(Array.isArray(pair)&&pair.length===2) ids.add(readId(pair[0],pair[1]));
          } catch { /* Ignore malformed legacy entries. */ }
        }
      }
    } catch { /* Storage is optional. */ }
  }
  return ids;
}

export function useReadIds(owner:string) {
  const [snapshot,setSnapshot]=useState({owner:'',ids:new Set<string>()});
  useEffect(()=>{
    const sync=(event?:Event)=>{
      if(event instanceof StorageEvent && event.key && !event.key.endsWith(':'+owner)) return;
      const ids=readSet(owner);
      if(event instanceof CustomEvent && event.detail?.owner===owner){
        for(const id of event.detail.ids) ids.add(id);
      }
      setSnapshot({owner,ids});
    };
    sync();
    window.addEventListener('storage',sync);
    window.addEventListener(change,sync);
    return ()=>{
      window.removeEventListener('storage',sync);
      window.removeEventListener(change,sync);
    };
  },[owner]);
  const ids=owner===snapshot.owner?snapshot.ids:new Set<string>();
  function mark(keys:string[]){
    if(!owner) return;
    const next=Array.from(new Set([...keys,...ids,...readSet(owner)]));
    try { localStorage.setItem(prefix+owner,JSON.stringify(next)); } catch { /* Same-tab state still works. */ }
    window.dispatchEvent(new CustomEvent(change,{detail:{owner,ids:next}}));
  }
  return {ids,mark};
}
