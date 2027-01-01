# iPhone sem licença anual

O Planner pode chegar ao iPhone pela web: a pessoa abre um endereço no Safari e escolhe **Adicionar à Tela de Início**. Ele ganha ícone e abre em tela cheia, sem App Store e sem a licença de desenvolvedor da Apple.

A interface já funciona no navegador. Falta:

1. Um manifesto e um `service worker`, para abrir sem internet.
2. Um endereço HTTPS para hospedar a pasta `dist`. São arquivos parados, e existem serviços gratuitos para isso.
3. Testar no Safari: arrastar segurando, teclado e fontes.

**O que se perde:** lembretes na hora, que na web pedem um servidor, e a garantia do arquivo local. O iPhone pode limpar os dados de sites, então a cópia manual ganha importância.

Se um dia a licença valer a pena, a mesma interface entra em uma casca nativa, como no Android.
