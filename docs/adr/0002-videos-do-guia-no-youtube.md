---
status: accepted
---

# Vídeos do guia no YouTube, não em armazenamento próprio

Depois que o Blob foi pausado duas vezes pelo limite de transferência do plano gratuito da Vercel (17/10 e 12/12/2026), todo Vídeo do guia passou a ser link do YouTube, de qualquer canal, e o painel deixou de aceitar arquivo de vídeo. Alternativas consideradas: o plano Pro da Vercel (custo mensal) e o Cloudflare R2 (sem custo de saída, mas exige o domínio na Cloudflare e refazer o envio). Escolhemos o YouTube pelo custo zero e pela simplicidade para quem administra, aceitando o anúncio eventual e a dependência do dono de cada vídeo. A orientação vem do YouTube: Short é em pé, o resto é deitado.

Substitui o ADR 0001: a Miniatura passa a ser a imagem que o YouTube gera para o vídeo, e não um `.jpg` gravado ao lado dele no Blob.
