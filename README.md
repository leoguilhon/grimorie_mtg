# Grimoire MTG

App Android para montar e ver decks de Magic: The Gathering. Uso pessoal, sem fins lucrativos.

Os dados das cartas (em inglês) vêm do Scryfall e vão dentro do app; as imagens são baixadas
na primeira vez que aparecem e ficam guardadas no aparelho. Os decks ficam só no aparelho.

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm install` | instala as dependências |
| `npm run cards` | gera `assets/cards.db` (obrigatório antes do primeiro uso; baixa cerca de 82 MB) |
| `npm run cards -- --fresh` | baixa a base mais nova do Scryfall e gera de novo |
| `npm run web` | abre no navegador, para testar |
| `npm test` e `npm run typecheck` | verificações |
| `npm run apk` | gera o APK no EAS Build (exige conta gratuita da Expo) |
| `python scripts/make-icons.py` | redesenha os ícones (exige Pillow) |

## Atualizar as cartas

1. `npm run cards -- --fresh`
2. Aumente `android.versionCode` em `app.json`.
3. `npm run apk` e instale por cima: os decks continuam no aparelho.

## Onde fica cada coisa

- `src/app/`: telas
- `src/components/hand.tsx` e `src/lib/fan.ts`: a mão de cartas (gestos e geometria)
- `src/lib/rules.ts` e `formats.ts`: formatos, banimentos e validação
- `src/lib/decklist.ts`: leitura de listas
- `src/lib/deckcode.ts`: código de deck (`GRM1...`), com a arte de cada carta e a capa; o formato está descrito no arquivo
- `src/components/export-sheet.tsx` e `src/app/list.tsx`: exportar e importar, por lista ou código
- `src/components/cover-picker.tsx`: escolha da capa do deck
- `scripts/logo/`: imagens que formam o ícone
- `src/components/art-picker.tsx` e `src/lib/prints.ts`: escolha de arte (todas as impressões em inglês)

Grimoire MTG is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by
Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
