const equipe = document.getElementById('equipe');
const pesquisa = document.getElementById('pesquisa');
const filtroCargo = document.getElementById('filtro-cargo');
const novoUsuario = document.getElementById('novo-usuario');

let usuarios = [];

// Buscar usuarios
async function buscarUsuarios() {

    try {

        const resposta = await fetch('/usuarios');

        if (!resposta.ok) {
            equipe.textContent = 'Não foi possível consultar os usuários.';
            return;
        }

        usuarios = await resposta.json();

        filtrarUsuarios();

    } catch (erro) {
        equipe.textContent = 'Erro ao conectar com o servidor.';
    }
}

// Exibir usuarios
function exibirUsuarios(lista) {

    equipe.innerHTML = '';

    if (lista.length === 0) {
        equipe.textContent = 'Nenhum usuário encontrado.';
        return;
    }

    lista.forEach(usuario => {

        const card = document.createElement('article');
        card.className = 'card-usuario';

        card.innerHTML = `
            <div class="iniciais"></div>
            <h2 class="nome"></h2>
            <p class="cargo"></p>
            <span class="status"></span>

            <hr class="divisoria">

            <div class="informacoes">

                <div class="informacao">
                    <span>Nível de acesso</span>
                    <strong class="perfil"></strong>
                </div>

                <div class="informacao">
                    <span>E-mail</span>
                    <strong class="email"></strong>
                </div>

            </div>

            <button class="gerenciar">
                Gerenciar usuário
            </button>

            <button class="excluir">
                Excluir usuário
            </button>
        `;

        card.querySelector('.iniciais').textContent =
            usuario.nome.substring(0, 2).toUpperCase();

        card.querySelector('.nome').textContent = usuario.nome;
        card.querySelector('.cargo').textContent = usuario.perfil;
        card.querySelector('.perfil').textContent = usuario.perfil;
        card.querySelector('.email').textContent = usuario.email;

        const status = card.querySelector('.status');

        status.textContent = '● ' + usuario.status;

        if (usuario.status === 'Ativo') {
            status.className = 'status-ativo';
        } else {
            status.className = 'status-inativo';
        }

        // Editar usuario
        card.querySelector('.gerenciar').addEventListener('click', function () {

            window.location.href = '/cadastro-usuario.html?id=' + usuario.id;

        });

        // Excluir usuario
        card.querySelector('.excluir').addEventListener('click', function () {

            excluirUsuario(usuario.id);

        });

        equipe.appendChild(card);
    });
}

// Filtrar usuarios
function filtrarUsuarios() {

    const nome = pesquisa.value.toLowerCase();
    const cargo = filtroCargo.value;

    const lista = usuarios.filter(usuario => {

        const nomeEncontrado =
            usuario.nome.toLowerCase().includes(nome);

        const cargoEncontrado =
            cargo === '' || usuario.perfil === cargo;

        return nomeEncontrado && cargoEncontrado;
    });

    exibirUsuarios(lista);
}

// Excluir usuario
async function excluirUsuario(id) {

    const confirmar = confirm('Deseja realmente excluir este usuário?');

    if (!confirmar) return;

    try {

        const resposta = await fetch('/usuarios/' + id, {
            method: 'DELETE'
        });

        const resultado = await resposta.json();

        alert(resultado.mensagem);

        if (resposta.ok) {
            buscarUsuarios();
        }

    } catch (erro) {
        alert('Erro ao excluir usuário.');
    }
}

// Novo usuario
novoUsuario.addEventListener('click', function () {

    window.location.href = '/cadastro-usuario.html';

});

pesquisa.addEventListener('input', filtrarUsuarios);
filtroCargo.addEventListener('change', filtrarUsuarios);

buscarUsuarios();