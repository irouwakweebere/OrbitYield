import {test} from 'node:test';import {strict as assert} from 'node:assert';import {decimal,decimalOrZero} from './payment';
test('decimal amounts are exact down to the stroop',()=>{assert.equal(decimal('10.0000001'),100000001n);assert.equal(decimal('922337203685.4775807'),9223372036854775807n);assert.equal(decimalOrZero('0.0000000'),0n)});
test('rejects invalid or unsafe payment amounts',()=>{for(const value of ['0','-1','1e4','0.00000001','922337203685.4775808','1.','',1,null])assert.throws(()=>decimal(value))});
