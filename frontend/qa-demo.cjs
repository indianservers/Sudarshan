const run=require("./local-qa.cjs"), assert=require("node:assert/strict");
const config=require("./qa.example.json");
let broken=false;
const server=require("node:http").createServer((req,res)=>{
  if(req.url==="/health") return res.end(JSON.stringify({ok:broken?"yes":true}));
  res.setHeader("Content-Type","text/html");
  res.end(`<!doctype html><html lang="en"><title>Greeting</title><main><h1>Welcome</h1>
  <label>Name<input id="name"></label><button onclick="document.querySelector('output').textContent='Hello '+document.querySelector('input').value">Greet</button><output></output>
  ${broken?'<input>':''}</main></html>`);
});
server.listen(0,"127.0.0.1",async()=>{
  try{
    config.origin="http://127.0.0.1:"+server.address().port;
    const bad=structuredClone(config);
    bad.name="local-demo-fail";
    bad.pages[0].maxLoadMs=0;
    broken=true;
    assert.ok(await run(bad)>=3);
    const fails=require("./test-results/local-qa/local-demo-fail/result.json").checks.filter(c=>!c.ok);
    console.log(fails);
    for(const suffix of ["load","label","JSON schema"]) assert.ok(fails.some(c=>c.label.endsWith(suffix)));
    broken=false;
    assert.equal(await run(config,true),0);
    assert.equal(await run(config),0);
  }finally{server.close();}
});
