const tabela = document.getElementById('tabela-pacientes');
const total = document.getElementById('total-pacientes');

const busca = document.getElementById('busca');
const filtroStatus = document.getElementById('filtro-status');
const filtroConvenio = document.getElementById('filtro-convenio');

// Armazenar pacientes e usuario conectado
let listaPacientes = [];
let usuarioConectado = null;
let iniciandoAtendimento = false;

// Buscar usuario conectado
async function carregarUsuario() {

    try {

        const resposta = await fetch('/sessao');

        if (!resposta.ok) {

            return;
        }

        usuarioConectado = await resposta.json();

    } catch (erro) {

        console.error(erro);
    }
}

// Buscar pacientes
async function carregarPacientes() {

    try {

        const resposta = await fetch('/pacientes');

        if (!resposta.ok) {

            throw new Error('Erro ao buscar pacientes');
        }

        listaPacientes = await resposta.json();

        filtrarPacientes();

    } catch (erro) {

        console.error(erro);
        total.textContent = 'Erro ao carregar pacientes';
    }
}

// Filtrar pacientes
function filtrarPacientes() {

    const texto = busca.value.toLowerCase().trim();
    const status = filtroStatus.value;
    const convenio = filtroConvenio.value;

    const pacientesFiltrados = listaPacientes.filter(paciente => {

        const nome = paciente.nome.toLowerCase();
        const cpf = paciente.cpf || '';
        const prontuario = String(paciente.id).padStart(6, '0');
        const textoCPF = texto.replace(/[.-]/g, '');

        const correspondeBusca =
            nome.includes(texto) ||
            (textoCPF !== '' && cpf.includes(textoCPF)) ||
            prontuario.includes(texto);

        const correspondeStatus =
            status === '' || paciente.status === status;

        const correspondeConvenio =
            convenio === '' || paciente.convenio === convenio;

        return correspondeBusca &&
            correspondeStatus &&
            correspondeConvenio;

    });

    exibirPacientes(pacientesFiltrados);
}

// Preencher tabela
function exibirPacientes(pacientes) {

    tabela.innerHTML = '';

    pacientes.forEach(paciente => {

        const linha = document.createElement('tr');

        const dados = [
            String(paciente.id).padStart(6, '0'),
            paciente.nome,
            formatarCPF(paciente.cpf),
            paciente.telefone,
            paciente.convenio || '-',
            formatarData(paciente.data_cadastro),
            '-'
        ];

        dados.forEach(dado => {

            const coluna = document.createElement('td');
            coluna.textContent = dado;
            linha.appendChild(coluna);

        });

        const colunaAcoes = document.createElement('td');

        // Botao editar
        const editar = document.createElement('a');

        editar.textContent = 'Editar';
        editar.className = 'botao-editar';
        editar.href = 'cadastro-paciente.html?id=' + paciente.id;

        // Botao excluir
        const excluir = document.createElement('button');

        excluir.textContent = 'Excluir';
        excluir.className = 'botao-excluir';

        excluir.addEventListener('click', function () {

            excluirPaciente(paciente.id);
        });

        colunaAcoes.appendChild(editar);
        colunaAcoes.appendChild(excluir);

        // Exibir atendimento somente para medicos
        if (
            usuarioConectado &&
            usuarioConectado.perfil === 'Médico' &&
            paciente.status === 'Ativo'
        ) {

            const atender = document.createElement('button');

            atender.textContent = 'Atender';
            atender.className = 'botao-atender';

            atender.addEventListener('click', function () {

                iniciarAtendimento(paciente.id, paciente.nome, atender);
            });

            colunaAcoes.appendChild(atender);
        }

        linha.appendChild(colunaAcoes);
        tabela.appendChild(linha);

    });

    total.textContent =
        `Mostrando ${pacientes.length} de ${listaPacientes.length} pacientes`;

    if (pacientes.length === 0) {

        const linha = document.createElement('tr');
        const coluna = document.createElement('td');

        coluna.colSpan = 8;
        coluna.textContent = 'Nenhum paciente encontrado';
        coluna.style.textAlign = 'center';

        linha.appendChild(coluna);
        tabela.appendChild(linha);
    }
}

// Iniciar atendimento
async function iniciarAtendimento(id, nome, botao) {

    if (iniciandoAtendimento) {

        return;
    }

    const confirmar = confirm(
        'Deseja iniciar um novo atendimento para ' + nome + '?'
    );

    if (!confirmar) {

        return;
    }

    iniciandoAtendimento = true;
    botao.disabled = true;

    try {

        const resposta = await fetch('/atendimentos', {

            method: 'POST',

            headers: {
                'Content-Type': 'application/json'
            },

            body: JSON.stringify({
                paciente_id: Number(id)
            })
        });

        const resultado = await resposta.json();

        if (!resposta.ok) {

            alert(resultado.mensagem || 'Erro ao iniciar atendimento');

            iniciandoAtendimento = false;
            botao.disabled = false;

            return;
        }

        // Abrir anamnese com o ID do atendimento
        window.location.href =
            'anamnese.html?id=' + resultado.id;

    } catch (erro) {

        console.error(erro);

        alert('Nao foi possivel confirmar o atendimento. Verifique os atendimentos antes de tentar novamente.');
    }
}

// Excluir paciente
async function excluirPaciente(id) {

    const confirmar = confirm(
        'Deseja realmente excluir este paciente?'
    );

    if (!confirmar) return;

    try {

        const resposta = await fetch('/pacientes/' + id, {

            method: 'DELETE'
        });

        const resultado = await resposta.json();

        alert(resultado.mensagem);

        if (resposta.ok) {

            carregarPacientes();
        }

    } catch (erro) {

        alert('Erro ao excluir paciente');
    }
}

// Formatar data
function formatarData(data) {

    if (!data) return '-';

    return new Date(data).toLocaleDateString('pt-BR');
}

// Formatar CPF
function formatarCPF(cpf) {

    if (!cpf) return '-';

    return cpf.replace(
        /^(\d{3})(\d{3})(\d{3})(\d{2})$/,
        '$1.$2.$3-$4'
    );
}

// Eventos dos filtros
busca.addEventListener('input', filtrarPacientes);

filtroStatus.addEventListener('change', filtrarPacientes);

filtroConvenio.addEventListener('change', filtrarPacientes);

// Iniciar pagina
async function iniciarPagina() {

    await carregarUsuario();

    await carregarPacientes();
}

iniciarPagina();