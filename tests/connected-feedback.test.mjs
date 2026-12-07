import test from 'node:test';
import assert from 'node:assert/strict';
import {feedback,feedbackSnapshot,clearFeedback,subscribeFeedback,setAuthNotice,consumeAuthNotice} from '../src/features/connected/feedback.ts';

test('inline feedback replacement keeps latest notice when an old timer dismisses',()=>{
  const previous=globalThis.window;globalThis.window={};let changes=0;const stop=subscribeFeedback(()=>changes++);
  try{feedback.success('Đã lưu');const first=feedbackSnapshot();feedback.success('Đã chuyển');const last=feedbackSnapshot();
    clearFeedback(first.id);assert.equal(feedbackSnapshot(),last);assert.equal(changes,2);clearFeedback(last.id);assert.equal(feedbackSnapshot(),null);
  }finally{stop();globalThis.window=previous;}
});
test('auth notices survive redirect once, whitelist storage and reject stale/future data',()=>{
  const previous=globalThis.sessionStorage,store=new Map();globalThis.sessionStorage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)??null,removeItem:k=>store.delete(k)};
  try{setAuthNotice('passwordChanged');assert.equal(consumeAuthNotice(),'passwordChanged');assert.equal(consumeAuthNotice(),null);
    store.set('jira-auth-notice',JSON.stringify({code:'<script>bad</script>',at:Date.now()}));assert.equal(consumeAuthNotice(),null);
    store.set('jira-auth-notice',JSON.stringify({code:'passwordChanged',at:Date.now()-600001}));assert.equal(consumeAuthNotice(),null);
    store.set('jira-auth-notice',JSON.stringify({code:'registered',at:Date.now()+60000}));assert.equal(consumeAuthNotice(),null);
  }finally{globalThis.sessionStorage=previous;}
});
