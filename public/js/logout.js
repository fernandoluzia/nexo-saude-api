const botaoSair = document.getElementById('botao-sair');

botaoSair.addEventListener('click', async function () {

    try {

        const resposta = await fetch('/logout', {
            method: 'POST'
        });

        if (resposta.ok) {
            window.location.href = '/login.html';
        } else {
            alert('Erro ao sair do sistema');
        }

    } catch (erro) {

        alert('Erro ao conectar com o servidor');

    }

});
