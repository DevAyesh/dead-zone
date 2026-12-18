import {MAX_PENDING_ACTIONS, type PlayerAction} from './protocol'

/** Accepts a contiguous, bounded action stream; later packets can retry unacknowledged actions. */
export function createActionBuffer(){
 const queue:PlayerAction[]=[]
 let accepted=0, executed=0
 return {
  accept(actions:readonly PlayerAction[]){
   for(const action of actions){
    if(action.id<=accepted)continue
    if(action.id!==accepted+1||queue.length>=MAX_PENDING_ACTIONS)break
    queue.push(action);accepted=action.id
   }
  },
  take(){
   const action=queue.shift()
   if(action)executed=action.id
   return action
  },
  get ack(){return executed}
 }
}

