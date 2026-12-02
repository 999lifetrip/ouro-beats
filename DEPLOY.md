# OURO BEATS — Passo a Passo de Deploy (`beat.omelhorvendedoronline.com.br`)

Guia completo para colocar o catálogo **OURO BEATS** (21 beats de Lunn, WAV + MP3, checkout PIX R$ 50,00) no ar na sua VPS com **Coolify**.

---

## Passo 1: Apontar o Subdomínio `beat` na Hostinger (1 minuto)

1. Acesse o painel da **Hostinger** (hPanel).
2. Vá em **Domínios** e selecione `omelhorvendedoronline.com` *(confirme se o domínio é `.com` ou `.com.br`)*.
3. Entre em **DNS / Gerenciamento de DNS** e crie um registro **Tipo A**:
   - **Tipo:** `A`
   - **Nome:** `beat`
   - **Aponta para (IP):** `187.127.0.79` *(IP da sua VPS Coolify)*
   - **TTL:** `300`
4. Salve o registro.

---

## Passo 2: Subir os Arquivos para o GitHub (Somente Prévias Públicas)

A pasta local privada `media/` contém os arquivos completos de entrega (21 MP3 + 21 WAV) e **não deve ser versionada no Git nem incluída na imagem Docker**.
* **`public/`, `config/`, `assets/`, `previews/` (21 prévias de 30s em MP3), `server.js`, `Dockerfile`:** arquivos públicos da vitrine e do player.
* **`media/`:** mantida exclusivamente em armazenamento privado fora do repositório e fora do container público.

---

## Passo 3: Criar a Aplicação no Coolify (`http://187.127.0.79:8000`)

1. Acesse **http://187.127.0.79:8000** e entre no seu projeto.
2. Clique em **+ New Resource** ➔ **Application** ➔ selecione seu repositório GitHub (`ouro-beats`).
3. Em **Build Pack**, deixe **`Dockerfile`** (detectado automaticamente na raiz).
4. Em **Configuration / General**:
   - **Domains:** `https://beat.omelhorvendedoronline.com.br`
   - **Ports Exposes:** `3010`
5. Em **Storages (Persistent Volumes)**: não monte `media/` nem substitua `/app/previews` por volumes públicos.
6. Clique em **Deploy**!

O Coolify vai construir a imagem `node:20-alpine`, configurar o Proxy/SSL HTTPS automático (Let's Encrypt) e deixar o site online na porta `3010`.

---

## Passo 4: Conferência Final Pós-Deploy

1. Abra **`https://beat.omelhorvendedoronline.com.br/health`** ➔ deve retornar `{"ok":true,"service":"ouro-beats","port":3010}`.
2. Teste tocar um beat no celular e no computador, abrir **🛒 Comprar Beat (R$ 50,00)** e conferir:
   - Chave PIX (CPF): `09658990983` (**Luan Batista**)
   - Botão **Já fiz o PIX** abrindo seu WhatsApp **`(41) 8706-2166`**.
3. A entrega do pacote completo (`WAV + MP3`) ao comprador ocorre pelo WhatsApp após confirmação manual do PIX de R$ 50,00. As rotas `/media/` e `/download/` permanecem bloqueadas (`404`).
