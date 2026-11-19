import { randomUUID } from 'node:crypto';
import { expect,test } from 'vitest';
import { videoInput } from './video-reference.js';
test.each(['test_id0001\n','test_id0001\r','test_id0001\r\n','test_id0001 '])('reference ID rejects trailing characters %j',videoId=>{
  expect(()=>videoInput({commandId:randomUUID(),expectedRevision:'0',videoId})).toThrow();
});
test.each(['0\n','1\n','9223372036854775808','01'])('video revision is canonical %j',expectedRevision=>{
  expect(()=>videoInput({commandId:randomUUID(),expectedRevision,videoId:null})).toThrow();
});
