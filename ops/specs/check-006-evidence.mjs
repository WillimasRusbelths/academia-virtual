import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';

// Recheck the published technical evidence without private logs or credentials.
const read=file=>readFileSync(file,'utf8');
const sha=text=>createHash('sha256').update(text).digest('hex');
const root='specs/006-pulido-aplicacion/evidence/';
const report=JSON.parse(read(root+'automated-results.json'));
const parity=JSON.parse(read(root+'parity-results.json'));
assert.equal(report.baseline,'52ed047');
assert.equal(report.remoteActionsRun,false);
assert.equal(report.groups,15);
assert.equal(report.runs.length,17); // Pulido has three separate viewport runs.
const expectedCounts={infrastructure:5,identity:21,registration:14,'first-admin':14,'admin-users':20,'password-reset':36,security:28,profile:8,accessibility:56,'login-timing':1,'academic-offering':168,enrollment:160,materials:42,classes:76,'polish-360':53,'polish-768':53,'polish-1280':53};
assert.deepEqual(report.runs.map(r=>r.group).sort(),Object.keys(expectedCounts).sort());
assert.equal(report.e2ePassed,808);
assert.equal(report.e2ePassed,report.cases.length);
for(const field of ['e2eSkipped','e2eFailed','e2eRetries'])assert.equal(report[field],0);
for(const item of report.cases)assert.ok(item.id);
assert.equal(new Set(report.cases.map(c=>[c.file,c.project,c.id].join('|'))).size,report.cases.length);
for(const run of report.runs){
  assert.equal(run.passed,expectedCounts[run.group],`Inventario incompleto: ${run.group}`);
  assert.equal(run.passed,report.cases.filter(c=>c.group===run.group).length);
  for(const field of ['skipped','failed','retries'])assert.equal(run[field],0);
}
const configs=['playwright.config.ts',...['identity','registration','first-admin','admin-users','password-reset','security','profile','accessibility','login-timing','academic-offering','enrollment','materials','classes','polish'].map(name=>`playwright.${name}.config.ts`)];
assert.deepEqual([...new Set(report.runs.map(r=>r.config))].sort(),configs.sort());
assert.equal(report.manualE2ERechecks.length,3);
const materialRecheck=report.manualE2ERechecks[0];
assert.equal(materialRecheck.group,'materials');assert.equal(materialRecheck.initialPassed,41);
assert.equal(materialRecheck.initialFailed,1);assert.equal(materialRecheck.finalPassed,42);
assert.equal(materialRecheck.assertionTimeoutChanged,false);
assert.match(materialRecheck.originalReportSha256,/^[a-f0-9]{64}$/);
assert.equal(materialRecheck.finalReportSha256,report.runs.find(r=>r.group==='materials').reportSha256);
const academicRecheck=report.manualE2ERechecks[1];
assert.equal(academicRecheck.group,'academic-offering');assert.equal(academicRecheck.initialPassed,167);
assert.equal(academicRecheck.initialFailed,1);assert.equal(academicRecheck.finalPassed,168);
assert.equal(academicRecheck.assertionTimeoutChanged,false);
assert.deepEqual(academicRecheck.sourceChangesSinceOriginal,['apps/web/tests/e2e/academic-offering-ui.spec.ts']);
assert.match(academicRecheck.originalReportSha256,/^[a-f0-9]{64}$/);
assert.equal(academicRecheck.finalReportSha256,report.runs.find(r=>r.group==='academic-offering').reportSha256);
const enrollmentRecheck=report.manualE2ERechecks[2];
assert.equal(enrollmentRecheck.group,'enrollment');assert.equal(enrollmentRecheck.initialPassed,159);
assert.equal(enrollmentRecheck.initialFailed,1);assert.equal(enrollmentRecheck.finalPassed,160);
assert.equal(enrollmentRecheck.assertionTimeoutChanged,false);
assert.deepEqual(enrollmentRecheck.sourceChangesSinceOriginal,['apps/web/tests/e2e/enrollment-expiration.spec.ts']);
assert.match(enrollmentRecheck.originalReportSha256,/^[a-f0-9]{64}$/);
assert.equal(enrollmentRecheck.finalReportSha256,report.runs.find(r=>r.group==='enrollment').reportSha256);
assert.deepEqual(report.quality.map(q=>q.name),['versions','lint','build','api-enrollment-types','api-materials-types','api-classes-types','web-enrollment-types','web-materials-types','web-classes-types','web-polish-types','api-mail-types','unit','probe-generate','db-generate','probe-migrate','probe-check','integration','crypto-mail']);
for(const quality of report.quality)if(quality.name!=='integration')assert.equal(quality.exit,0,quality.name);
assert.equal(report.quality.find(q=>q.name==='unit').testTotals.length,2);
for(const name of ['integration','crypto-mail'])assert.equal(report.quality.find(q=>q.name===name).testTotals.length,1);
const tree=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?tree(dir+'/'+e.name):[dir+'/'+e.name]);
const expectedIntegration=[...tree('apps/api/tests/integration').filter(f=>/\.(?:spec|test)\.[cm]?[jt]sx?$/.test(f)),'apps/api/tests/compatibility/runtime.spec.ts','apps/api/tests/compatibility/postgres.spec.ts'].map(f=>f.replace('apps/api/','')).sort();
const integration=report.quality.find(q=>q.name==='integration');
assert.deepEqual(integration.files.map(f=>f.file).sort(),expectedIntegration);
assert.ok(integration.exit===0||integration.exit===1);
assert.equal(report.qualityRawExit,integration.exit);
assert.equal(integration.totalTests,integration.testTotals[0]+integration.initialFailedTests);
assert.equal(integration.files.reduce((n,f)=>n+f.cases,0),integration.totalTests);
assert.equal(integration.reconciledPassedCases,integration.totalTests);
const failedFiles=integration.files.filter(f=>f.initialStatus==='failed');
if(integration.exit===0){assert.equal(integration.initialFailedTests,0);assert.deepEqual(failedFiles,[]);}
else{
  assert.equal(integration.status,'COMPLETED_WITH_RECORDED_FAILURES_AND_VERIFICATIONS');
  assert.equal(integration.initialFailedTests,2);
  const expectedFailures=['tests/integration/mail-adapters.spec.ts','tests/integration/mail-delivery.spec.ts'];
  assert.deepEqual(failedFiles.map(f=>f.file).sort(),expectedFailures);
  assert.deepEqual(integration.verifications.map(v=>v.file).sort(),expectedFailures);
  for(const f of failedFiles){assert.equal(f.cases,25);assert.equal(f.initialFailedTests,1);}
  for(const v of integration.verifications){
  assert.equal(v.exit,0);assert.equal(v.passed,25);assert.equal(v.failed,0);assert.equal(v.skipped,0);
  assert.equal(v.cases.length,25);assert.equal(new Set(v.cases.map(c=>c.title)).size,25);
  assert.ok(v.cases.every(c=>c.status==='passed'&&Number.isFinite(c.durationMs)));
  assert.equal(v.sourceFileUnchangedSinceInitial,!v.file.endsWith('mail-delivery.spec.ts'));
  for(const digest of [v.reportSha256,v.buildLogSha256])assert.match(digest,/^[a-f0-9]{64}$/);
  if(v.file.endsWith('mail-adapters.spec.ts')){
    assert.equal(v.outcome,'VERIFIED_AFTER_HARNESS_CORRECTION');
    assert.equal(v.environmentCorrection.kind,'missingOpenSSL');
    assert.equal(v.environmentCorrection.repositoryApiDockerfileIncludesTool,true);
    assert.equal(v.environmentCorrection.repositoryApiDockerfileSha256,sha(read('apps/api/Dockerfile').replaceAll('\r\n','\n')));
    assert.match(read('apps/api/Dockerfile'),/apt-get install[^\n]*openssl/);
    assert.equal(v.environmentCorrection.donorImage,'postgres:16.14-bookworm');
    assert.equal(v.environmentCorrection.binarySha256,'b2eca5aab93387bfd865ba65df16b904458229093a380bf03f391b1e10658304');
    assert.equal(v.environmentCorrection.configurationSha256,'7ae8cae2e64856b34c80276deb1dcf60f76da27bc1e00382201ba7bb7dc33311');
    assert.match(v.environmentCorrection.version,/^OpenSSL 3\.0\.20.*Library: OpenSSL 3\.0\.22/);
  }else assert.equal(v.outcome,'VERIFIED_AFTER_TEST_COORDINATION_CORRECTION');
  }
}
for(const source of report.reviewedSources)assert.equal(sha(read(source.file).replaceAll('\r\n','\n')),source.sha256,`Evidencia desactualizada: ${source.file}`);
assert.deepEqual(report.runtimeAudits.map(a=>a.pack),['a','b','c','quality','polish-360','polish-768','polish-1280','materials-repair','academic-repair','enrollment-repair','enrollment-final']);
assert.equal(report.workflowReview.excludedFromRuntime,true);
assert.equal(report.workflowReview.productSourcesUnchanged,true);
const testOnlyUpdates=report.workflowReview.testOnlyUpdates;
const academicTests=['catalog','harness','preparation','ui'].map(name=>`apps/web/tests/e2e/academic-offering-${name}.spec.ts`);
const enrollmentTests=['harness','us1'].map(name=>`apps/web/tests/e2e/enrollment-${name}.spec.ts`);
const finalTests=['apps/api/tests/integration/mail-delivery.spec.ts','apps/web/tests/e2e/enrollment-expiration.spec.ts'];
const changedGroup=file=>file.includes('/mail-delivery.')?'integration':file.includes('/enrollment-')?'enrollment':'academic-offering';
assert.deepEqual(testOnlyUpdates.map(s=>s.file),[...academicTests,...enrollmentTests,...finalTests].sort());
for(const update of testOnlyUpdates){assert.equal(report.reviewedSources.find(s=>s.file===update.file).sha256,update.after);assert.notEqual(update.before,update.after);assert.deepEqual(update.groups,[changedGroup(update.file)]);}
assert.equal(report.workflowReview.currentSha256,report.reviewedSources.find(s=>s.file==='.github/workflows/v00-linux.yml').sha256);
const runtimeManifest=report.reviewedSources.map(s=>{const update=testOnlyUpdates.find(u=>u.file===s.file);return update?{...s,sha256:update.before}:s;});
const manifestSha256=sha(JSON.stringify(runtimeManifest,null,2)+'\n');
const finalManifestSha256=sha(JSON.stringify(report.reviewedSources,null,2)+'\n');
const stageUpdates={initial:[],prior:academicTests.slice(0,3),academic:academicTests,enrollment:[...academicTests,...enrollmentTests],final:[...academicTests,...enrollmentTests,...finalTests].sort()};
const stageHashes=Object.fromEntries(Object.entries(stageUpdates).map(([name,applied])=>{
  const manifest=report.reviewedSources.map(s=>{const update=testOnlyUpdates.find(u=>u.file===s.file);return update&&!applied.includes(s.file)?{...s,sha256:update.before}:s;});
  const digest=sha(JSON.stringify(manifest,null,2)+'\n');
  assert.deepEqual(report.workflowReview.sourceStages[name].updatesApplied,applied);
  assert.equal(report.workflowReview.sourceStages[name].sha256,digest);return [name,digest];
}));
assert.equal(stageHashes.initial,manifestSha256);assert.equal(stageHashes.final,finalManifestSha256);
const priorManifestSha256=stageHashes.prior;
assert.equal(report.workflowReview.priorSnapshotSha256,priorManifestSha256);
for(const verification of integration.verifications??[]){
  const audit=verification.runtimeAudit;
  const sourceSet=verification.file.endsWith('mail-delivery.spec.ts')?'final':'prior';
  assert.equal(audit.sourceSet,sourceSet);assert.equal(audit.manifestSha256,stageHashes[sourceSet]);assert.equal(audit.checked,report.reviewedSources.length-1);
  assert.equal(audit.mismatches,0);assert.equal(audit.extraOrMissingFiles,0);assert.equal(audit.user,1000);
}
for(const audit of report.runtimeAudits){const stage=audit.pack==='enrollment-final'?'final':audit.pack==='enrollment-repair'?'enrollment':audit.pack==='academic-repair'?'academic':audit.pack==='b'||audit.pack==='materials-repair'?'prior':'initial';assert.equal(audit.sourceSet,stage);assert.equal(audit.manifestSha256,stageHashes[stage]);assert.equal(audit.checked,report.reviewedSources.length-1);assert.equal(audit.mismatches,0);assert.equal(audit.extraOrMissingFiles,0);assert.equal(audit.user,1000);}
assert.equal(report.polishPassed,report.cases.filter(c=>c.group.startsWith('polish-')).length);
assert.equal(report.loginTiming.total,20);
assert.equal(report.loginTiming.accesses.length,20);
assert.equal(new Set(report.loginTiming.accesses.map(a=>a.access)).size,20);
assert.ok(report.loginTiming.accesses.every(a=>a.valid&&Number.isFinite(a.milliseconds)));
assert.equal(report.loginTiming.passed,report.loginTiming.accesses.filter(a=>a.milliseconds<3000).length);
assert.ok(report.loginTiming.passed>=19);
assert.deepEqual(report.renderedContrast.map(c=>c.width),[360,768,1280]);
for(const contrast of report.renderedContrast)assert.equal(contrast.belowThreshold,0);
const separate=new Set(['polish-enrollment.spec.ts','polish-race-commands.spec.ts','polish-contrast-reservation.spec.ts','polish-accessibility-reservation.spec.ts']);
const expected=report.cases.filter(c=>c.group.startsWith('polish-')&&!separate.has(c.file)&&!c.title.startsWith('T040 método:'));
assert.equal(parity.cases,expected.length);
assert.equal(parity.records.length,expected.length);
assert.deepEqual(parity.records.map(p=>p.project+'|'+p.test).sort(),expected.map(c=>c.project+'|'+c.title).sort());
assert.equal(parity.financialTables,15);
assert.equal(parity.financialMismatches,0);
assert.equal(parity.capacityOrPeriodMismatches,0);
for(const record of parity.records){assert.equal(record.before,record.after);assert.equal(record.capacityBefore,record.capacityAfter);assert.equal(record.equal,true);assert.equal(record.capacityEqual,true);}
console.log(JSON.stringify({e2ePassed:report.e2ePassed,groups:report.groups,quality:report.quality.length,integrationOriginalExit:integration.exit,integrationInitialFailures:integration.initialFailedTests,verifiedFileCases:(integration.verifications??[]).reduce((n,v)=>n+v.passed,0),reviewedSources:report.reviewedSources.length,financialSnapshots:parity.cases,unchangedCapacityAndPeriods:true}));
