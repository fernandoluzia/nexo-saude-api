const tabela = document.getElementById('tabela-consultas');
const pesquisa = document.getElementById('pesquisa');
const filtroData = document.getElementById('filtro-data');
const filtroStatus = document.getElementById('filtro-status');
const botaoFiltrar = document.getElementById('filtrar');

let consultas = [];

// Buscar consultas
async function buscarConsultas() {

    try {

        const resposta = await fetch('/consultas');

        if (resposta.status === 401) {
            window.location.href = '/login.html';
            return;
        }

        if (!resposta.ok) {
            alert('Erro ao buscar consultas.');
            return;
        }

        consultas = await resposta.json();

        atualizarIndicadores();
        filtrarConsultas();

    } catch (erro) {
        alert('Erro ao conectar com o servidor.');
    }
}

// Atualizar indicadores
function atualizarIndicadores() {

    document.getElementById('total-agendadas').textContent =
        consultas.filter(c => c.status === 'Agendada').length;

    document.getElementById('total-confirmadas').textContent =
        consultas.filter(c => c.status === 'Confirmada').length;

    document.getElementById('total-realizadas').textContent =
        consultas.filter(c => c.status === 'Realizada').length;

    document.getElementById('total-canceladas').textContent =
        consultas.filter(c => c.status === 'Cancelada').length;
}

// Exibir consultas
function exibirConsultas(lista) {

    tabela.innerHTML = '';

    if (lista.length === 0) {

        tabela.innerHTML = `
            <tr>
                <td colspan="7">Nenhuma consulta encontrada.</td>
            </tr>
        `;

        return;
    }

    lista.forEach(consulta => {

        const linha = document.createElement('tr');

        linha.innerHTML = `
            <td class="paciente"></td>
            <td class="data-consulta"></td>
            <td class="horario"></td>
            <td class="medico"></td>
            <td class="tipo"></td>

            <td>
                <span class="status"></span>
            </td>

            <td class="acoes">

                <a class="visualizar" href="#" title="Visualizar">
                    <i class="bi bi-eye"></i>
                </a>

                <a class="editar" href="#" title="Editar">
                    <i class="bi bi-pencil"></i>
                </a>

                <a class="excluir" href="#" title="Excluir">
                    <i class="bi bi-trash"></i>
                </a>

            </td>
        `;

        linha.querySelector('.paciente').textContent = consulta.paciente;

        linha.querySelector('.data-consulta').textContent =
            consulta.data_consulta.slice(0, 10).split('-').reverse().join('/');

        linha.querySelector('.horario').textContent =
            consulta.horario.slice(0, 5);

        linha.querySelector('.medico').textContent = consulta.medico;
        linha.querySelector('.tipo').textContent = consulta.tipo || '-';

        const status = linha.querySelector('.status');

        status.textContent = consulta.status;
        status.classList.add(consulta.status.toLowerCase());

        linha.querySelector('.editar').href =
            '/cadastro-consulta.html?id=' + consulta.id;

        linha.querySelector('.visualizar').addEventListener('click', function (evento) {

            evento.preventDefault();

            alert(
                'Paciente: ' + consulta.paciente +
                '\nMédico: ' + consulta.medico +
                '\nStatus: ' + consulta.status +
                '\nObservações: ' + (consulta.observacoes || 'Nenhuma')
            );

        });

        linha.querySelector('.excluir').addEventListener('click', function (evento) {

            evento.preventDefault();

            excluirConsulta(consulta.id);

        });

        tabela.appendChild(linha);
    });
}

// Filtrar consultas
function filtrarConsultas() {

    const nome = pesquisa.value.toLowerCase();
    const data = filtroData.value;
    const status = filtroStatus.value;

    const lista = consultas.filter(consulta => {

        const nomeEncontrado =
            consulta.paciente.toLowerCase().includes(nome);

        const dataEncontrada =
            data === '' || consulta.data_consulta.slice(0, 10) === data;

        const statusEncontrado =
            status === '' || consulta.status === status;

        return nomeEncontrado && dataEncontrada && statusEncontrado;
    });

    exibirConsultas(lista);
}

// Excluir consulta
async function excluirConsulta(id) {

    const confirmar = confirm('Deseja realmente excluir esta consulta?');

    if (!confirmar) return;

    try {

        const resposta = await fetch('/consultas/' + id, {
            method: 'DELETE'
        });

        const resultado = await resposta.json();

        alert(resultado.mensagem);

        if (resposta.ok) {
            buscarConsultas();
        }

    } catch (erro) {
        alert('Erro ao excluir consulta.');
    }
}

// Eventos dos filtros
pesquisa.addEventListener('input', filtrarConsultas);
botaoFiltrar.addEventListener('click', filtrarConsultas);

// Filtrar pelos indicadores
const cartoes = document.querySelectorAll('.cartao');

cartoes.forEach(cartao => {

    cartao.addEventListener('click', function (evento) {

        evento.preventDefault();

        filtroStatus.value = cartao.dataset.status;

        filtrarConsultas();
    });
});

buscarConsultas();
