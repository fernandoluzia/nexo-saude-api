# NEXO Saúde

Sistema de gestão para clínicas e consultórios médicos, desenvolvido como projeto acadêmico.

## Objetivo

Facilitar o gerenciamento de pacientes, consultas, atendimentos e prontuários médicos em um único sistema.

## Tecnologias utilizadas

- HTML5
- CSS3
- JavaScript
- Node.js
- MySQL
- Git e GitHub
- Figma

## Funcionalidades

- Cadastro de empresas
- Login e autenticação
- Gerenciamento de usuários
- Cadastro de pacientes
- Gerenciamento de consultas
- Atendimentos médicos
- Anamnese
- Exame físico
- Diagnóstico
- Prescrição médica
- Solicitação e gerenciamento de exames
- Evolução clínica
- Anexos e documentos
- Controle de acesso por perfil e empresa

## Como executar o projeto

### 1. Pré-requisitos

- Node.js
- Git
- XAMPP com MySQL
- Navegador atualizado

### 2. Clonar o repositório

```bash
git clone -b dev https://github.com/fernandoluzia/nexo-saude-api.git
cd nexo-saude-api
```

### 3. Instalar as dependências

```bash
npm ci
```

### 4. Configurar o banco de dados

1. Inicie o MySQL pelo XAMPP.
2. Acesse o phpMyAdmin.
3. Importe o arquivo `database/schema.sql`.
4. O banco utilizado pelo projeto é `nexo_saude`.

O arquivo `schema.sql` contém a estrutura das 14 tabelas, sem os registros cadastrados.

### 5. Configurar as variáveis de ambiente

Crie uma cópia do arquivo de exemplo:

```powershell
Copy-Item .env.example .env
```

Configure o arquivo `.env` de acordo com o MySQL instalado no computador:

```env
DB_HOST=localhost
DB_PORT=3307
DB_USER=root
DB_PASSWORD=
DB_NAME=nexo_saude

PORT=3000
```

Se o MySQL utilizar a porta 3306, altere `DB_PORT` para `3306`.

Não compartilhe o arquivo `.env` nem senhas reais.

### 6. Iniciar o servidor

Com o MySQL ligado e as dependências instaladas, execute:

```bash
node index.js
```

Também é possível iniciar pelo Windows utilizando dois cliques no arquivo:

`iniciar-nexo.bat`

Mantenha a janela do servidor aberta enquanto utilizar o sistema.

### 7. Acessar o sistema

Abra o navegador e acesse:

http://localhost:3000/login.html

Para a primeira utilização, acesse a tela de cadastro de empresa e crie a empresa e o administrador inicial.

Cada computador deverá utilizar seu próprio banco de dados e suas próprias credenciais.

## Banco de dados

O sistema possui 14 tabelas:

- empresas
- usuarios
- pacientes
- consultas
- atendimentos
- anamnese
- exame_fisico
- diagnostico
- prescricao
- prescricao_medicamentos
- pedidos_exames
- itens_exames
- evolucao
- anexos

## Status do projeto

Em desenvolvimento.

Os módulos principais do prontuário clínico foram implementados. A tela de Configurações e outras melhorias continuam em desenvolvimento.

## Segurança

O sistema é um projeto acadêmico e deve ser utilizado somente com dados fictícios durante os testes.

Não utilize informações reais de pacientes.

## Autor

Fernando Luzia

GitHub: https://github.com/fernandoluzia

## Cadastro inicial para demonstracao

Apos importar o schema.sql e configurar o arquivo .env,
execute os comandos abaixo no PowerShell:

```powershell
$env:NEXO_ADMIN_PASSWORD = Read-Host "Digite uma senha de demonstracao"
node database/seed.js
Remove-Item Env:NEXO_ADMIN_PASSWORD
@'

## Cadastro inicial para demonstracao

Apos importar o schema.sql e configurar o .env,
execute no PowerShell:

    $env:NEXO_ADMIN_PASSWORD = Read-Host "Digite uma senha de demonstracao"
    node database/seed.js
    Remove-Item Env:NEXO_ADMIN_PASSWORD

Email: admin@nexo.example
Senha: definida durante a execucao.
Perfil: Administrador.

Utilize somente em um banco novo de demonstracao.
O script nao altera empresas ja cadastradas.

