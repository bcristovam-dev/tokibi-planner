# Compilar

## O que precisa

| Para | Programas |
| --- | --- |
| Interface | Node.js 22.18 ou mais novo |
| Windows | Node.js e Rust |
| Android | JDK 17 e Android SDK 34, com Build Tools 35 |

São os mesmos do Tokibi Desktop e do Tokibi CAM.

## Dois cliques

| Arquivo | Faz | Saída |
| --- | --- | --- |
| `gerar-apk.bat` | Monta a interface, compila e oferece instalar pelo cabo USB | `target/instaladores/TokibiPlanner-<versão>.apk` |
| `gerar-windows.bat` | Monta a interface, compila o Planner e o põe dentro do [instalador](visao-geral.md#instalador-do-windows-appsinstalador) | `target/instaladores/TokibiPlanner_<versão>_x64-setup.exe` |
| `preparar-release.bat` | Junta os dois para uma [release](../releases.md), com [SBOM e Grype](../seguranca/sbom.md) | `target/release-prep/v<versão>` |

Na primeira vez, os dois primeiros baixam o que falta. Se a janela for fechada no meio da instalação, a próxima rodada refaz. O registro completo fica em `target/logs`.

O APK usa a chave de teste do Android, criada em cada PC. Serve para instalar no próprio celular. Um APK feito em outro PC não atualiza este: seria preciso guardar uma cópia, desinstalar e juntar de novo.

## Atualizar o Android

Estas três versões só funcionam em certas combinações, então sobem juntas e à mão:

| Peça | Versão | Onde muda |
| --- | --- | --- |
| Plugin do Android | 8.13.2 | `apps/android/build.gradle.kts` |
| Kotlin | 2.3.21 | `apps/android/build.gradle.kts` |
| Gradle | 8.13 | `apps/android/gradle/wrapper/gradle-wrapper.properties` |

Antes de trocar uma delas, confira as tabelas do [plugin do Android](https://developer.android.com/build/releases/about-agp) e do [Kotlin](https://kotlinlang.org/docs/gradle-configure-project.html). O Dependabot só propõe correções dessas três.

## Desenvolver

Em `apps/planner`:

| Comando | Faz |
| --- | --- |
| `npm run dev` | Abre em `http://127.0.0.1:1440` e refaz a cada mudança |
| `npm run check` | Confere os tipos |
| `npm test` | Testa as regras |
| `npm run build` | Confere e monta `dist` |

Para ver só a tela do instalador, rode `node montar.mjs --tela` em `apps/instalador`. O resultado fica em `dist` e precisa do programa para responder aos botões. Os testes do motor rodam com `cargo test` na mesma pasta.

## Artes

Só quando a arte mudar, na raiz do projeto:

```powershell
node ferramentas\gerar-pecas.mjs
node ferramentas\gerar-icone.mjs
node ferramentas\gerar-lata.mjs
python ferramentas\preparar_pets.py ..\tokibi-desktop\media\companheiro apps\planner\public\arte\pets
```

Os dois últimos usam Python: `pip install pillow numpy opencv-python`.

## Versão

Ao subir a versão, mude em:

- `apps/planner/package.json` (referência)
- `apps/windows/package.json`, `apps/windows/src-tauri/tauri.conf.json` e `apps/windows/src-tauri/Cargo.toml`
- `apps/android/app/build.gradle.kts`: `versionName`, e some 1 em `versionCode`
- `apps/instalador/tela/novidades.json`: até duas linhas curtas, que aparecem para quem atualiza
- `CHANGELOG.md`
