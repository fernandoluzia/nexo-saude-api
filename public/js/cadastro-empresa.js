const formulario = document.getElementById('form-empresa');
const botao = document.querySelector('.botao');

formulario.addEventListener('submit', async function (evento) {

    evento.preventDefault();

    // Dados da empresa
    const empresa = document.getElementById('empresa').value;
    const cnpj = document.getElementById('cnpj').value;
    const telefone = document.getElementById('telefone').value;
    const emailEmpresa = document.getElementById('email-empresa').value;

    // Dados do administrador
    const nome = document.getElementById('nome').value;
    const cpf = document.getElementById('cpf').value;
    const email = document.getElementById('email').value;
    const senha = document.getElementById('senha').value;
    const confirmarSenha = document.getElementById('confirmar-senha').value;
    const termos = document.getElementById('termos').checked;

    // Validar senha
    if (senha.length < 8) {
        alert('A senha deve ter pelo menos 8 caracteres.');
        return;
    }

    if (senha !== confirmarSenha) {
        alert('As senhas não são iguais.');
        return;
    }

    // Organizar os dados
    const dados = {
        empresa: empresa,
        cnpj: cnpj,
        telefone: telefone,
        email_empresa: emailEmpresa,
        nome: nome,
        cpf: cpf,
        email: email,
        senha: senha,
        confirmar_senha: confirmarSenha,
        termos: termos
    };

    botao.disabled = true;
    botao.textContent = 'Cadastrando...';

    try {

        // Enviar para a API
        const resposta = await fetch('/empresas', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(dados)
        });

        const resultado = await resposta.json();

        if (resposta.ok) {
            alert('Empresa cadastrada com sucesso!');
            window.location.href = '/login.html';
        } else {
            alert(resultado.mensagem);
        }

    } catch (erro) {

        alert('Erro ao conectar com o servidor.');

    } finally {

        botao.disabled = false;
        botao.textContent = 'Criar conta';

    }

});