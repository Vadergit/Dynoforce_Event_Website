// Durable per-entry outbox. Never remove an entry until its server outcome is confirmed.
export function createOutbox(storage, prefix) {
  function rows() {
    const entries=[];
    for(let i=0;i<storage.length;i++){
      const key=storage.key(i);
      if(!key?.startsWith(prefix))continue;
      try {const row=JSON.parse(storage.getItem(key));if(row?.id&&row.uid)entries.push(row);}catch{}
    }
    return entries.sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id));
  }
  function add(request,uid,day,id,createdAt=Date.now()) {
    const row={...request,uid,day,id,createdAt};
    storage.setItem(prefix+id,JSON.stringify(row));
    return row;
  }
  function remove(id){storage.removeItem(prefix+id);}
  return {rows,add,remove};
}
