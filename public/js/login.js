const formulario = document.getElementById('form-login');
const botao = document.querySelector('.botao-entrar');

formulario.addEventListener('submit', async function (evento) {

    evento.preventDefault();

    // Pegar os dados
    const email = document.getElementById('email').value;
    const senha = document.getElementById('senha').value;

    const dados = {
        email: email,
        senha: senha
    };

    botao.disabled = true;
    botao.textContent = 'Entrando...';

    try {

        // Enviar os dados
        const resposta = await fetch('/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(dados)
        });

        const resultado = await resposta.json();

        if (resposta.ok) {
            window.location.href = '/dashboard.html';
        } else {
            alert(resultado.mensagem);
        }

    } catch (erro) {

        alert('Erro ao conectar com o servidor.');

    } finally {

        botao.disabled = false;
        botao.textContent = 'Entrar';

    }

});