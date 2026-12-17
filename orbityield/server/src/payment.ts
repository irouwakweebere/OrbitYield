/** Convert a Stellar decimal amount to stroops without floating-point rounding. */
export function decimal(s:unknown):bigint {
 if(typeof s!=='string'||!/^\d{1,12}(\.\d{1,7})?$/.test(s))throw Error('Amount must be a positive decimal with at most 7 decimal places.');
 const n=decimalOrZero(s);if(n<=0n||n>9223372036854775807n)throw Error('Amount is out of range.');return n;
}
export function decimalOrZero(s:string):bigint {
 if(!/^\d+(\.\d{1,7})?$/.test(s))throw Error('Invalid balance data from Horizon.');
 const [a,b='']=s.split('.');return BigInt(a)*10000000n+BigInt(b.padEnd(7,'0'));
}
