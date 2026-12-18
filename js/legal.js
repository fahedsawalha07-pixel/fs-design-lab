// Terms, privacy (EN/AR), your-data controls, licences, first-visit notice.
(function(){
const OWNER='Fahed Sawalha', EMAIL='Fahed.sawalha07@gmail.com', UPDATED='12 December 2026';
const KEYS=[
  ['fs.vehicle','Car setup values (mass, wheelbase, tracks, CG, tyres, grip)','إعدادات السيارة (الكتلة، قاعدة العجلات، المسارات، مركز الثقل، الإطارات، التماسك)'],
  ['fs.chassis','Chassis frame geometry, tube sizes and materials, load cases and per-tube settings','هندسة الشاصي، أقطار الأنابيب ومواد التصنيع، حالات الأحمال وإعدادات كل أنبوب'],
  ['fs.susp','Suspension hardpoints and link tube sizes','نقاط تثبيت نظام التعليق وأقطار أذرعه'],
  ['fs.pack','Packaging parts list, positions and the driver template position','قائمة القطع ومواقعها في التغليف وموقع قالب السائق'],
  ['fs.aero','Wind tunnel settings and wing designs (not your uploaded model)','إعدادات النفق الهوائي وتصاميم الأجنحة (وليس النموذج الذي ترفعه)'],
  ['fs.preset','Selected car baseline preset (FS27-Evo or Classic CV)','النموذج الأساسي المختار للسيارة (FS27-Evo أو Classic CV)'],
  ['fs.customMaterials','Materials you added to the library','المواد التي أضفتها إلى المكتبة'],
  ['fs.noticeSeen','That you closed the "work is saved in this browser" notice','أنك أغلقت تنبيه "يُحفظ عملك في هذا المتصفح"'],
];
const DATA_KEYS=KEYS.map(k=>k[0]);
const ls={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v);return true}catch(e){return false}},del:k=>{try{localStorage.removeItem(k)}catch(e){}}};

function terms(){document.getElementById('termsApp').innerHTML=`<div class="card" style="max-width:80ch">
 <p><b>Last updated:</b> ${UPDATED}. Run by ${FS.esc(OWNER)}. Contact: ${FS.esc(EMAIL)}.</p>
 <h3>What this tool is</h3><p>FS preliminary design lab is a free tool for early-stage design work by student teams. Every result is a <b>preliminary estimate</b> from simplified models: beam-element frame analysis, rigid-link suspension statics, a surface-pressure body drag estimate and an inviscid vortex-lattice wing solver. It is not certified engineering analysis.</p>
 <h3>Do not rely on it alone</h3><p>Do not use the results as the only basis for any safety-critical decision, for the Structural Equivalency Spreadsheet (SES), the Electrical System Form or any other competition submission, or for manufacturing a part. Check every design with qualified people, recognised analysis software and physical testing, and follow the official rules of your competition.</p>
 <h3>No warranty</h3><p>The tool is provided "as is" and "as available", without warranties of any kind, express or implied, including accuracy, fitness for a particular purpose and non-infringement. Rules summaries may be out of date or incomplete; the official rules always take priority.</p>
 <h3>Limitation of liability</h3><p>To the fullest extent the applicable law allows, the people who run this tool are not liable for any loss, damage, injury or cost arising from using it or relying on its results. Nothing here limits liability that cannot be limited by law.</p>
 <h3>Acceptable use</h3><p>Use it for lawful design, learning and team work. Do not try to disrupt the site, upload files you have no right to use, or present its output as certified analysis.</p>
 <h3>Not affiliated</h3><p>This tool is an independent project. It is not affiliated with, endorsed by or connected to Formula Student Germany, Formula Student UK, SAE International or any Formula Student or Formula SAE competition.</p>
 <h3>Changes</h3><p>These terms may change as the tool changes; the date above shows the latest version.</p></div>`}

function privacy(){const rows=KEYS.map(k=>`<tr><td><code>${k[0]}</code></td><td>${k[1]}</td></tr>`).join('');const rowsAr=KEYS.map(k=>`<tr><td><code dir="ltr">${k[0]}</code></td><td>${k[2]}</td></tr>`).join('');
 document.getElementById('privacyApp').innerHTML=`<div class="cols">
 <div class="card"><h3>Privacy notice</h3>
  <p><b>Last updated:</b> ${UPDATED}. This tool is run by ${FS.esc(OWNER)}. Contact for any privacy question or request: ${FS.esc(EMAIL)}.</p>
  <p><b>In short: we do not collect your data.</b> There are no accounts, no analytics, no advertising, no tracking and no cookies. The site loads only its own files and sends nothing about you to us or anyone else. Our host serves the files and may keep standard technical server logs, as any web host does.</p>
  <h3>What is saved, and where</h3><p>Your work is saved only in your own browser's local storage on this device, so it is there when you come back. Nobody else, including us, can see it. These are the only entries:</p>
  <div class="scroll"><table><thead><tr><th>Key</th><th>What it holds</th></tr></thead><tbody>${rows}</tbody></table></div>
  <p>These entries are strictly necessary for the tool to keep your own work, so no consent banner is needed.</p>
  <h3>Uploaded CAD files</h3><p>STL and OBJ files you drop into the wind tunnel are read inside your browser. They are never uploaded, sent or stored anywhere, and are forgotten when you close or reload the page.</p>
  <h3>How long it is kept</h3><p>Until you delete it. Use "Delete all saved data" below, or clear this site's data in your browser settings.</p>
  <h3>Your rights</h3><p>Under the Jordan Personal Data Protection Law No. 24 of 2023, the EU and UK GDPR and similar laws you can access, copy, correct and erase your personal data and object to its use. Because everything stays in your browser, you can do all of this yourself with the controls below. If you have a question or complaint, write to ${FS.esc(EMAIL)}. You can also complain to your data protection authority.</p>
 </div>
 <div class="card" dir="rtl" lang="ar" style="font-family:system-ui,'Segoe UI',Tahoma,sans-serif"><h3 style="font-family:inherit">إشعار الخصوصية</h3>
  <p><b>آخر تحديث:</b> 12 كانون الأول 2026. يدير هذه الأداة ${FS.esc(OWNER)}. للتواصل بخصوص أي سؤال أو طلب يتعلق بالخصوصية: <span dir="ltr">${FS.esc(EMAIL)}</span>.</p>
  <p><b>باختصار: نحن لا نجمع بياناتك.</b> لا توجد حسابات ولا أدوات تحليل ولا إعلانات ولا تتبع ولا ملفات تعريف ارتباط (كوكيز). يحمّل الموقع ملفاته فقط ولا يرسل أي معلومات عنك إلينا أو إلى أي جهة أخرى. قد يحتفظ مزوّد الاستضافة بسجلات تقنية اعتيادية كما تفعل أي خدمة استضافة.</p>
  <h3 style="font-family:inherit">ما الذي يُحفظ وأين</h3><p>يُحفظ عملك فقط في التخزين المحلي لمتصفحك على هذا الجهاز حتى تجده عند عودتك. لا يستطيع أحد غيرك، ونحن منهم، الاطلاع عليه. هذه هي البيانات الوحيدة المحفوظة:</p>
  <div class="scroll"><table><thead><tr><th>المفتاح</th><th>محتواه</th></tr></thead><tbody>${rowsAr}</tbody></table></div>
  <p>هذه البيانات ضرورية تماماً لحفظ عملك، لذلك لا حاجة إلى طلب موافقة.</p>
  <h3 style="font-family:inherit">ملفات التصميم المرفوعة</h3><p>تُقرأ ملفات STL وOBJ التي تضعها في النفق الهوائي داخل متصفحك فقط، ولا تُرفع أو تُرسل أو تُخزَّن في أي مكان، وتُنسى عند إغلاق الصفحة أو إعادة تحميلها.</p>
  <h3 style="font-family:inherit">مدة الاحتفاظ</h3><p>حتى تحذفها بنفسك، باستخدام زر "حذف جميع البيانات المحفوظة" أدناه أو بمسح بيانات هذا الموقع من إعدادات المتصفح.</p>
  <h3 style="font-family:inherit">حقوقك</h3><p>بموجب قانون حماية البيانات الشخصية الأردني رقم 24 لسنة 2023 واللائحة العامة لحماية البيانات في الاتحاد الأوروبي والمملكة المتحدة والقوانين المشابهة، يحق لك الاطلاع على بياناتك الشخصية ونسخها وتصحيحها ومحوها والاعتراض على استخدامها. ولأن كل شيء يبقى في متصفحك، يمكنك القيام بذلك بنفسك عبر الأدوات أدناه. لأي سؤال أو شكوى راسلنا على <span dir="ltr">${FS.esc(EMAIL)}</span>، ويمكنك أيضاً تقديم شكوى إلى الجهة المختصة بحماية البيانات.</p>
 </div></div>
 <div class="card" style="margin-top:18px" id="yourData"><h3>Your data</h3><p class="note">Everything below happens in your browser.</p>
  <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
   <button class="btn" id="pdExport" type="button">Export saved data (JSON)</button>
   <button class="btn" id="pdCopy" type="button">Copy as text</button>
   <label class="btn" for="pdFile" style="display:inline-flex;align-items:center">Import a JSON file<input id="pdFile" type="file" accept=".json,application/json" style="position:absolute;width:1px;height:1px;opacity:0"></label>
   <button class="btn" id="pdDelete" type="button" style="border-color:var(--bad);color:var(--bad)">Delete all saved data</button></div>
  <div id="pdConfirm" hidden class="msg" style="margin-top:10px">This permanently deletes your car setup, chassis, suspension, packaging, wind tunnel settings and custom materials from this browser. <button class="btn small" id="pdYes" type="button" style="margin-left:6px;border-color:var(--bad);color:var(--bad)">Yes, delete everything</button> <button class="btn small" id="pdNo" type="button">Cancel</button></div>
  <p id="pdMsg" role="status" aria-live="polite" class="note" style="margin-top:8px"></p>
  <textarea id="pdText" rows="5" hidden readonly aria-label="Saved data as JSON" style="width:100%;font:13px monospace"></textarea></div>`;
 const msg=t=>document.getElementById('pdMsg').textContent=t;
 const dump=()=>{const o={app:'fs-design-lab',version:1,exported:new Date().toISOString(),data:{}};for(const k of DATA_KEYS){const v=ls.get(k);if(v!==null){try{o.data[k]=JSON.parse(v)}catch(e){o.data[k]=v}}}return JSON.stringify(o,null,2)};
 document.getElementById('pdExport').onclick=()=>{const t=dump();try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'application/json'}));a.download='fs-design-lab-data.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);msg('Download started. If nothing downloaded (some embedded viewers block downloads), use "Copy as text".')}catch(e){msg('Downloads are blocked here; use "Copy as text".')}};
 document.getElementById('pdCopy').onclick=async()=>{const t=dump();const ta=document.getElementById('pdText');ta.hidden=false;ta.value=t;try{await navigator.clipboard.writeText(t);msg('Copied to the clipboard. It is also shown in the box below.')}catch(e){msg('Copy was blocked; select the text in the box below.')}};
 document.getElementById('pdFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>5e6){msg('That file is too large to be an export from this tool.');return}
   try{const o=JSON.parse(await f.text());if(o.app!=='fs-design-lab'||typeof o.data!=='object'||!o.data||Array.isArray(o.data))throw new Error('not an export from this tool');
     const d=o.data;
     if(d['fs.vehicle']&&typeof d['fs.vehicle']!=='object')throw new Error('invalid fs.vehicle section');
     if(d['fs.pack']&&(typeof d['fs.pack']!=='object'||(d['fs.pack'].items&&!Array.isArray(d['fs.pack'].items))))throw new Error('invalid fs.pack section');
     if(d['fs.customMaterials']&&!Array.isArray(d['fs.customMaterials']))throw new Error('invalid fs.customMaterials section');
     for(const k of DATA_KEYS){if(k!=='fs.noticeSeen')ls.del(k)}
     let n=0;for(const k of Object.keys(d)){if(!DATA_KEYS.includes(k)||k==='fs.noticeSeen')continue;if(ls.set(k,JSON.stringify(d[k])))n++}
     if(!d['fs.preset']) ls.set('fs.preset',JSON.stringify({base:'classic-cv',v:1}));
     msg(`Imported ${n} item(s). Reloading…`);setTimeout(()=>location.reload(),600)}catch(err){msg('Could not import: '+err.message+'.')}};
 document.getElementById('pdDelete').onclick=()=>{document.getElementById('pdConfirm').hidden=false;document.getElementById('pdYes').focus()};
 document.getElementById('pdNo').onclick=()=>{document.getElementById('pdConfirm').hidden=true;document.getElementById('pdDelete').focus()};
 document.getElementById('pdYes').onclick=()=>{for(const k of DATA_KEYS)ls.del(k);ls.del('fs.desktopAero');ls.del('fs.flowHidden');msg('All saved data deleted. Reloading…');setTimeout(()=>{location.hash='#chassis';location.reload()},600)};
}

function licences(){const ofl=FS.esc(OFL_SHORT);document.getElementById('licencesApp').innerHTML=`<div class="card" style="max-width:90ch">
 <h3>three.js r128 and OrbitControls</h3><p>Bundled in <code>vendor/</code>. Full licence file: <a href="vendor/LICENSE-three.txt">LICENSE-three.txt</a>.</p>
 <pre style="white-space:pre-wrap;font-size:13px;background:var(--panel);padding:10px;border-radius:6px">${FS.esc(MIT)}</pre>
 <h3>Barlow and Barlow Semi Condensed fonts</h3><p>Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow). Licensed under the SIL Open Font License, Version 1.1, and served from this site's own files. Full licence: <a href="fonts/OFL.txt">OFL.txt</a>.</p>
 <pre style="white-space:pre-wrap;font-size:13px;background:var(--panel);padding:10px;border-radius:6px">${ofl}</pre>
 <h3>Formula Student rules</h3><p>The Rules sheet and the rule numbers quoted across the tool refer to the <i>Formula Student Rules 2027, Version 1.0</i>, published by Formula Student Germany. The tool summarises requirements in its own words and cites rule numbers; it does not reproduce the rules. Read the official document on the competition website for the authoritative text.</p>
 <h3>Lessons learned</h3><p>Written for this tool from general, widely shared Formula Student engineering experience. It does not copy any team's or competition's documents.</p>
 <h3>Not affiliated</h3><p>This tool is not affiliated with, endorsed by or connected to Formula Student Germany, Formula Student UK, SAE International or any other competition organiser.</p></div>`}
const MIT=`The MIT License

Copyright © 2010-2021 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.`;
const OFL_SHORT=`Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
`;

// First-visit saved-work notice is now integrated cleanly into the slim top bar in index.html (handled in app.js).
FS.initTerms=terms;FS.initPrivacy=privacy;FS.initLicences=licences;
})();
