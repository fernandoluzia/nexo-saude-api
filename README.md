# NEXO Saúde

Sistema de gestão para clínicas e consultórios médicos,
desenvolvido como projeto acadêmico.

## Objetivo

Facilitar o gerenciamento de pacientes, consultas,
atendimentos e prontuários médicos em um único sistema.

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
- Registro de anamnese
- Controle de acesso por perfil e empresa

## Como executar o projeto

### 1. Pré-requisitos

- Node.js
- Git
- XAMPP com MySQL
- Visual Studio Code (opcional)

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
4. Confira as configurações de conexão no arquivo
   `src/config/database.js`.

Configuração utilizada no desenvolvimento:

- Host: localhost
- Porta: 3307
- Usuário: root
- Senha: vazia
- Banco: nexo_saude

Caso seu MySQL utilize a porta 3306, altere a
configuração de conexão.

Importe o SQL somente em um ambiente de testes,
pois ele pode substituir tabelas existentes.

### 5. Iniciar o servidor

```bash
node index.js
```

### 6. Acessar o sistema

Abra o navegador e acesse:

http://localhost:3000

## Banco de dados

O sistema possui seis tabelas:

- empresas
- usuarios
- pacientes
- consultas
- atendimentos
- anamnese

O arquivo SQL contém somente a estrutura do banco,
sem os registros cadastrados.

## Status do projeto

Em desenvolvimento.

Algumas funcionalidades do prontuário médico ainda
estão sendo implementadas.

## Segurança

O sistema é um projeto acadêmico e deve ser utilizado
somente com dados fictícios durante os testes.

## Autor

Fernando Luzia

GitHub: https://github.com/fernandoluzia