# Idiomas do Solar Break

Cada arquivo JSON em `locales/` usa uma etiqueta de idioma, como `es.json` ou `pt-BR.json`.

1. Copie `locales/en.json` para o novo idioma. Preserve as chaves e os marcadores entre chaves, como `{n}`.
2. Traduza os valores e preencha `nativeName` com o nome do idioma na própria língua.
3. Execute `python build_locales.py` na pasta do jogo. O script confere as chaves e variáveis e gera `catalog.js`, necessário para abrir o HTML offline.
4. Recarregue o jogo e escolha o idioma em Configurações → Geral. Confira os menus, a pausa e o painel VR. Inclua os JSON e o catálogo gerado no mesmo commit.

O modo automático respeita a ordem de idiomas do navegador e usa inglês quando não há correspondência. A escolha manual fica salva por origem do navegador.
