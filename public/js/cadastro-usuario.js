const formulario = document.getElementById('form-usuario');
const botao = document.getElementById('cadastrar');

const parametros = new URLSearchParams(window.location.search);
const id = parametros.get('id');

// Buscar usuario para editar
async function buscarUsuario() {

    botao.disabled = true;

    try {

        const resposta = await fetch('/usuarios/' + id);

        if (!resposta.ok) {
            alert('Não foi possível consultar o usuário.');
            window.location.href = '/usuarios.html';
            return;
        }

        const usuario = await resposta.json();

        formulario.nome.value = usuario.nome;
        formulario.cpf.value = usuario.cpf;
        formulario.email.value = usuario.email;
        formulario.perfil.value = usuario.perfil;
        formulario.status.value = usuario.status;

        botao.disabled = false;

    } catch (erro) {
        alert('Erro ao buscar usuário.');
    }
}

// Preparar tela de edicao
if (id) {

    document.getElementById('titulo').textContent = 'Editar usuário';

    document.getElementById('descricao').textContent =
        'Atualize os dados do profissional.';

    document.getElementById('campo-status').hidden = false;
    document.getElementById('dados-senha').hidden = true;

    document.getElementById('senha').required = false;
    document.getElementById('confirmar-senha').required = false;

    botao.textContent = 'Salvar alterações';

    buscarUsuario();
}

// Cadastrar ou atualizar usuario
formulario.addEventListener('submit', async function (evento) {

    evento.preventDefault();

    const dados = {
        nome: formulario.nome.value,
        cpf: formulario.cpf.value,
        email: formulario.email.value,
        perfil: formulario.perfil.value,
        status: formulario.status.value
    };

    let rota = '/usuarios';
    let metodo = 'POST';

    if (id) {

        rota = '/usuarios/' + id;
        metodo = 'PUT';

    } else {

        const senha = document.getElementById('senha').value;

        const confirmarSenha =
            document.getElementById('confirmar-senha').value;

        if (senha !== confirmarSenha) {
            alert('As senhas não são iguais.');
            return;
        }

        dados.senha = senha;
    }

    botao.disabled = true;

    try {

        const resposta = await fetch(rota, {
            method: metodo,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(dados)
        });

        const resultado = await resposta.json();

        alert(resultado.mensagem);

        if (resposta.ok) {
            window.location.href = '/usuarios.html';
        }

    } catch (erro) {

        alert('Erro ao conectar com o servidor.');

    } finally {

        botao.disabled = false;
    }
});
