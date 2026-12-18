# Ponto Salute (JR System)

Relógio de ponto interno da Salute Clínica Médica.
Desenvolvido por JR System, Jeday Roget, (88) 98138-5466.

## Arquivos

| Arquivo | O que é |
|---|---|
| index.html | As telas do app |
| app.js | O funcionamento do app |
| config.js | **Endereço e chave do Supabase (único arquivo que você edita)** |
| logo.png, icon-192.png, icon-512.png | Logo e ícones |
| manifest.json | Permite "Adicionar à tela inicial" como app |

## Configurar

Abra o `config.js` e cole a **Project URL** e a **anon key** do Supabase.
Elas ficam no Supabase, em Project Settings > API.

## Acessos

| Usuário | Senha inicial | Abre |
|---|---|---|
| ponto | 0000 | Tela de bater o ponto (celular da porta) |
| gestor | 1041 | Painel do gestor |
| usuário do funcionário | PIN dele | Relatório do próprio funcionário |

Troque as senhas iniciais em **Gestor > Ajustes**.
