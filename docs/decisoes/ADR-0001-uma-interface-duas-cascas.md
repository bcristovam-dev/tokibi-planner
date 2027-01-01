# ADR-0001: uma interface, duas cascas

2026-12-31 · Aceita

## Contexto

O Planner precisa rodar no Windows e no Android, com o mesmo visual ilustrado, e ser mantido por uma pessoa. O Desktop já usa Tauri, com um app Android em Kotlin que abre uma interface web. O CAM usa Expo com React Native.

## Decisão

Uma interface em TypeScript, sem dependências em uso, dentro de duas cascas finas: Tauri no Windows e Kotlin puro no Android.

## Por que não as outras

| Opção | Motivo |
| --- | --- |
| Expo, como no CAM | A câmera pedia código nativo; o Planner não. O APK do CAM levou 17 minutos para compilar, e o Windows ficaria com outra interface |
| Tauri também no Android | Pediria NDK e Rust para celular, sem ganho para uma tela só |
| Dois apps nativos | Dobraria cada tela e cada correção |

## Consequências

- Cada tela é feita uma vez.
- A casca Android compila com as mesmas versões do Companion do Desktop, que já funcionam neste PC.
- O iPhone fica possível pela web.
- Recursos do aparelho, como widgets, pedem código em cada casca.
- A fluidez depende do WebView do celular.
