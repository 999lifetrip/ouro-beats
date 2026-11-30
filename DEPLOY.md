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

## Passo 2: Subir os Arquivos para o GitHub (Recomendado separar código das mídias pesadas)

A pasta `D:\AI KITNET\ouro-beats\media\` tem **1,10 GB** (42 arquivos: 21 MP3 + 21 WAV).
* **`public/`, `config/`, `assets/`, `server.js`, `Dockerfile`:** apenas **~14,4 MB** (sobe em segundos no GitHub).
* **`media/` (MP3 = 135 MB / WAV = 971 MB):**
  * **Opção A (Mais rápida e profissional — Volume Persistente na VPS):** Suba o código + capas (`14,4 MB`) para o repositório GitHub (ex.: `999lifetrip/ouro-beats`) e envie a pasta `media/` direto para o **Volume Persistente** da VPS via SFTP/WinSCP/FileZilla. Assim todo deploy futuro no Coolify leva menos de 10 segundos.
  * **Opção B (Tudo no Git):** Se quiser subir os MP3s (~135 MB) no repositório para tocar online imediato, suba os arquivos `.mp3` junto e deixe os `.wav` (ou envie os `.wav` por volume/SFTP, já que alguns `.wav` passam de 50 MB).

---

## Passo 3: Criar a Aplicação no Coolify (`http://187.127.0.79:8000`)

1. Acesse **http://187.127.0.79:8000** e entre no seu projeto.
2. Clique em **+ New Resource** ➔ **Application** ➔ selecione seu repositório GitHub (`ouro-beats`).
3. Em **Build Pack**, deixe **`Dockerfile`** (detectado automaticamente na raiz).
4. Em **Configuration / General**:
   - **Domains:** `https://beat.omelhorvendedoronline.com.br`
   - **Ports Exposes:** `3010`
5. Em **Storages (Persistent Volumes)** — essencial se for enviar `media/` via SFTP ou preservar edições em `beats.json`:
   - `/app/media` ➔ pasta de áudios MP3/WAV no host
   - `/app/config` ➔ pasta com `beats.json`
6. Clique em **Deploy**!

O Coolify vai construir a imagem `node:20-alpine`, configurar o Proxy/SSL HTTPS automático (Let's Encrypt) e deixar o site online na porta `3010`.

---

## Passo 4: Conferência Final Pós-Deploy

1. Abra **`https://beat.omelhorvendedoronline.com.br/health`** ➔ deve retornar `{"ok":true,"service":"ouro-beats","port":3010}`.
2. Teste tocar um beat no celular e no computador, abrir **🛒 Comprar Beat (R$ 50,00)** e conferir:
   - Chave PIX (CPF): `09658990983` (**Luan Batista**)
   - Botão **Já fiz o PIX** abrindo seu WhatsApp **`(41) 8706-2166`**.
3. Para liberar link direto de download a um comprador após confirmar o PIX de R$ 50,00, você pode enviar o arquivo no WhatsApp ou usar o link protegido:
   - `/download/<id-do-beat>/wav?key=OURO-VIP-2026`
   - `/download/<id-do-beat>/mp3?key=OURO-VIP-2026`
