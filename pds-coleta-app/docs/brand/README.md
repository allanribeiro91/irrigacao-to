# Marca Agro Coleta

Arquivos oficiais em `docs/brand/`:

| Arquivo | Uso |
|---------|-----|
| `icone-agro-coleta.svg` | Ícone oficial (app / favicon) |
| `logo-agro-coleta.svg` | Logo completa (fundo claro) |
| `logo-agro-coleta-negativa.svg` | Logo completa (fundo escuro) |

## Ícone

Database estilizada em cantos arredondados (`rx=14`), cores:

- fundo `#163528`
- corpo `#3f7d3c`
- topo `#8fd16a`
- traços `#c8e6a0`

## Tipografia da logo

| Elemento | Fonte | Peso | Tracking |
|----------|-------|------|----------|
| Agro Coleta (nome) | Space Grotesk | 700 | -0.045em |
| Coleta de dados offline | Manrope | 500 | 0.02em |

- [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk)
- [Manrope](https://fonts.google.com/specimen/Manrope)

No app: `src/components/BrandMark.tsx` (`BrandIcon` / `BrandLogo`).

Rasterizados em `assets/`: `icon.png`, `adaptive-icon.png`, `favicon.png`, `splash.png` (fundo `#163528`).
Cópias SVG também em `assets/brand/`.
