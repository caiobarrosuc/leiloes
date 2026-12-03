# Leilões: instalação (uma vez só, uns 15 minutos)

A app fica no **GitHub**, que é gratuito. O GitHub guarda a página e também lê os sites automaticamente de 6 em 6 horas. Você não precisa deixar o computador ligado.

## 1. Criar o repositório
1. Crie uma conta em https://github.com (se ainda não tiver).
2. Clique em **+ → New repository**.
   - Nome: `leiloes`
   - Marque **Public** (o GitHub Pages gratuito só funciona com repositório público; só aparecem dados públicos de leilões)
   - Clique em **Create repository**.
3. Na página do repositório, clique em **uploading an existing file**.
4. Descompacte o zip no Mac, abra a pasta `leiloes` e **arraste TUDO** o que está lá dentro para a página.
   ⚠️ A pasta `.github` fica escondida no Finder. Para a ver, carregue em **Cmd + Shift + .** (ponto) dentro da pasta.
   Ela tem de ir junto, porque é ela que faz a leitura automática.
5. Clique em **Commit changes**.

> Se a pasta `.github` não subir: em **Add file → Create new file**, escreva o nome
> `.github/workflows/atualizar.yml`, cole o conteúdo desse ficheiro e grave.

## 2. Ligar a página
**Settings → Pages →** em *Branch* escolha `main` e `/ (root)` → **Save**.
Daqui a 1–2 minutos a app fica em: `https://SEU-UTILIZADOR.github.io/leiloes`

## 3. Primeira leitura dos sites
Separador **Actions** → se pedir, clique em *I understand… enable* → **Atualizar leilões → Run workflow**.
Demora 5–15 minutos. Depois disso repete-se sozinha 4 vezes por dia.

## 4. Chave para adicionar sites pela app (opcional, mas recomendado)
1. https://github.com/settings/personal-access-tokens/new
2. Nome: `leiloes`, Expiração: 1 ano, **Repository access → Only select repositories → leiloes**
3. **Permissions → Repository permissions**:
   - **Contents: Read and write**
   - **Actions: Read and write**
4. **Generate token**, copie a chave.
5. Na app, no separador **Sites**, no fim da página: cole a chave e clique em **Guardar**.

A partir daí você adiciona ou remove sites e usa o botão ↻ direto na app (no telemóvel também).

## No telemóvel
Abra o link no Safari → Partilhar → **Adicionar ao ecrã principal**.

## Como funciona
- `sites.json`: a lista de sites (a app altera este ficheiro por você).
- `scraper/`: o leitor automático. Abre cada site num navegador invisível e encontra os "cartões" de lotes (título, valor, datas, cidade, foto, link).
- `data/leiloes.json`: os lotes lidos, que a página mostra com os filtros.
- Os leilões que já passaram são removidos automaticamente.

## Limites
- Alguns sites têm proteção anti-robô (Cloudflare). Na aba **Sites** eles aparecem com ⛔. A app não tenta contornar essa proteção, por isso abra esses sites diretamente. Muitos lotes desses leiloeiros aparecem também no *Leilão Imóvel*, que junta mais de 800 leiloeiros.
- Se um site novo aparecer com "Nenhum lote encontrado", experimente colar o link da página de **lista de lotes** em vez da página inicial. Se mesmo assim não der, peça ao Claude um leitor específico para esse site (é uma linha `"card": "seletor"` no `sites.json`).
