# Marca do PDS Coleta

O símbolo é um pivô central de irrigação visto de cima: o braço branco gira e deixa
a área irrigada em verde. No login, o mesmo pivô aparece animado na lavoura
(`src/components/CampoIrrigado.tsx`).

| Arquivo | Uso |
|---------|-----|
| `simbolo-pds.svg` | Símbolo oficial (ícone, abertura e favicon) |
| `simbolo-pds-mono.svg` | Uma cor só (ícone temático do Android) |

## Cores

- fundo `#0A1C6E`
- azul do pivô `#1F48E0` e `#4B78F7`
- verde irrigado `#6FCF3C`
- branco `#FFFFFF`

Botões e links do app continuam no azul do portal, `#0F33D5`.

## Imagens geradas

`npm run marca` recria os ícones, a abertura e o favicon em `assets/`, a partir dos SVGs de
`assets/brand/`. O tamanho e o fundo da abertura ficam no `app.json`.

## Marca anterior

Os arquivos `icone-agro-coleta`, `logo-agro-coleta*` e `gota-pin*` são da identidade
Agro Coleta e não são mais usados.
