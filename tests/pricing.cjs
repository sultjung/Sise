const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(name,'utf8');
const book=JSON.parse(read('data/market.json'));
const config=JSON.parse(read('data/config.json'));
const context={assert,book,settings:config};
vm.runInNewContext(read('assets/pricing.js') + '\n' + [
 'validateBook(book);',
 'assert.throws(()=>validateBook({...book,weeks:[{...book.weeks[0],cash:0}]}));',
 'assert.equal(median([]),null); assert.equal(median([5,2]),3.5);',
 'assert.equal(accept({terms:"cash"},"strict"),false);',
 'assert.equal(accept({terms:"cash",checked:true},"strict"),true);',
 'assert.equal(accept({terms:"finance",flag:"finance"},"raw"),false);',
 'assert.equal(accept({terms:"cash",flag:"conflict",checked:true},"strict"),false);',
 'assert.equal(accept({terms:"unspecified"},"extended"),true);',
 'const rows=[{key:"a",unit:100},{key:"a",unit:120},{key:"b",unit:200}];',
 'assert.equal(summarize(rows,true).iqd,155);assert.equal(summarize(rows,true).low,110);',
 'assert.equal(summarize(rows).iqd,120);assert.equal(summarize([]).iqd,null);',
 'config=settings; const a={sampleCount:5,iqd:120},b={sampleCount:6,iqd:100};',
 'assert.equal(change({...a,partial:true},b),null); assert.equal(change({...a,sampleCount:4},b),null);',
 'assert.equal(Math.round(change(a,b)),20);',
 'const r={id:"abc",terms:"cash",checked:true,created:"2026-10-01",unit:100};',
 'ledger={versions:[r,{...r,unit:111},{...r,unit:222}],weeks:["2026-10-01","2026-12-21","2027-01-04","2027-01-11"].map((date,i)=>({date,refs:[[0],[0],[1],[2]][i]}))};',
 'latest=ledger.weeks.at(-1); const q=periods(3,"strict");',
 'assert.equal(q.at(-2).label,"2026 Q4");assert.equal(q.at(-2).rows.length,1);',
 'assert.equal(q.at(-2).rows[0].unit,111);assert.equal(q.at(-1).rows.length,0);'
].join('\n'),context);
console.log('Pricing and ledger checks passed');
