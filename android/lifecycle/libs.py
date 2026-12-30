from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from subprocess import check_output
import zipfile
libs = """junit junit 4.13.2
org.hamcrest hamcrest-core 1.3
javax.inject javax.inject 1
javax.annotation javax.annotation-api 1.3.2
org.bouncycastle bcprov-jdk18on 1.80
androidx.test monitor 1.7.2
org.conscrypt conscrypt-openjdk-uber 2.5.2
org.yaml snakeyaml 2.4
androidx.test.espresso espresso-idling-resource 3.6.1
com.google.testparameterinjector test-parameter-injector 1.18
com.almworks.sqlite4java sqlite4java 1.0.392
com.ibm.icu icu4j 77.1
com.google.auto.value auto-value-annotations 1.11.0
com.google.errorprone error_prone_annotation 2.38.0
com.google.guava guava 33.4.8-jre
com.google.guava failureaccess 1.0.3
com.google.errorprone error_prone_annotations 2.38.0
org.ow2.asm asm 9.8
org.ow2.asm asm-analysis 9.8
org.ow2.asm asm-commons 9.8
org.ow2.asm asm-tree 9.8
org.ow2.asm asm-util 9.8
org.jspecify jspecify 1.0.0
org.robolectric nativeruntime-dist-compat 1.0.18""".splitlines()
for artifact in 'robolectric annotations junit pluginapi resources sandbox utils utils-reflector plugins-maven-dependency-resolver shadows-framework shadowapi nativeruntime'.split(): libs.append(f'org.robolectric {artifact} 4.15.1')
libs.append('org.robolectric android-all 15-robolectric-12650502')
Path('lib').mkdir(exist_ok=True)
def run(line):
 g,n,v=line.split()
 path=g.replace('.','/')+'/'+n+'/'+v+'/'+n+'-'+v
 ext='aar' if g.startswith('androidx') else 'jar'
 url=('https://dl.google.com/dl/android/maven2/' if ext=='aar' else 'https://repo.maven.apache.org/maven2/')+path+'.'+ext
 output=Path(f'lib/{n}-{v}.jar' if n=='android-all' else f'lib/{g}-{n}.jar')
 if output.exists(): return
 try:
  blob=check_output(['curl','-fsSL','--max-time','240','--retry','1',url])
  if ext=='aar':
   from io import BytesIO
   blob=zipfile.ZipFile(BytesIO(blob)).read('classes.jar')
  output.write_bytes(blob)
  print('ok',n,flush=True)
 except Exception as e: raise RuntimeError(f'Could not download {n}') from e
with ThreadPoolExecutor(max_workers=12) as t: list(t.map(run,libs))

