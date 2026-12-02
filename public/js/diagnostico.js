// Identificar o atendimento pela URL
const parametros = new URLSearchParams(window.location.search);
const atendimentoId = Number(parametros.get('id'));

// Identificar os botoes
const botaoSalvar = document.getElementById('botao-salvar');
const botaoLimpar = document.getElementById('botao-limpar');

// Armazenar o medico conectado
let medicoConectado = null;

// Controlar o diagnostico e a permissao de edicao
let diagnosticoExiste = false;
let podeEditar = false;

// Identificar os campos do diagnostico
const campos = [
    'hipotese_diagnostica',
    'cid_hipotese',
    'diagnostico_principal',
    'cid_principal',
    'situacao_diagnostico',
    'diagnosticos_secundarios',
    'cid_secundarios',
    'diagnosticos_diferenciais',
    'observacoes_clinicas'
];

// Bloquear ou liberar os campos
function bloquearCampos(bloquear) {

    for (const campo of campos) {

        document.getElementById(campo).readOnly = bloquear;
    }

    botaoSalvar.disabled = bloquear;
    botaoLimpar.disabled = bloquear;
}

// Verificar permissao de edicao
function verificarPermissao(atendimento) {

    if (
        medicoConectado &&
        medicoConectado.perfil === 'Médico' &&
        medicoConectado.id === atendimento.usuario_id &&
        atendimento.status === 'Em andamento'
    ) {

        podeEditar = true;
        bloquearCampos(false);

    } else {

        podeEditar = false;
        bloquearCampos(true);
    }
}

// Carregar atendimento
async function carregarAtendimento() {

    if (!Number.isInteger(atendimentoId) || atendimentoId <= 0) {

        document.getElementById('nome-paciente').textContent =
            'Nenhum atendimento selecionado';

        return;
    }

    try {

        const resposta = await fetch('/atendimentos/' + atendimentoId);

        if (!resposta.ok) {

            alert('Nao foi possivel carregar o atendimento');
            return;
        }

        const atendimento = await resposta.json();

        document.getElementById('nome-paciente').textContent =
            atendimento.paciente;

        document.getElementById('dados-paciente').textContent =
            atendimento.status;

        // Buscar os dados do paciente
        await carregarPaciente(
            atendimento.paciente_id,
            atendimento.status
        );

        // Buscar os dados do diagnostico
        const diagnosticoCarregado = await carregarDiagnostico();

        // Verificar permissao de edicao
        if (diagnosticoCarregado) {

            verificarPermissao(atendimento);
        }

    } catch (erro) {

        console.error(erro);
        alert('Erro ao carregar atendimento');
    }
}

// Calcular idade do paciente
function calcularIdade(dataNascimento) {

    if (!dataNascimento) {

        return 'Idade nao informada';
    }

    const nascimento = new Date(dataNascimento);
    const hoje = new Date();

    if (isNaN(nascimento.getTime()) || nascimento > hoje) {

        return 'Idade invalida';
    }

    let idade = hoje.getFullYear() - nascimento.getFullYear();

    const mes = hoje.getMonth() - nascimento.getMonth();

    if (mes < 0 || (mes === 0 && hoje.getDate() < nascimento.getDate())) {

        idade--;
    }

    if (idade === 0) {

        return 'Menor de 1 ano';
    }

    if (idade === 1) {

        return '1 ano';
    }

    return idade + ' anos';
}

// Carregar dados do paciente
async function carregarPaciente(pacienteId, status) {

    try {

        const resposta = await fetch('/pacientes/' + pacienteId);

        if (!resposta.ok) {

            console.error('Erro ao carregar paciente');
            return;
        }

        const paciente = await resposta.json();

        const idade = calcularIdade(paciente.data_nascimento);

        document.getElementById('nome-paciente').textContent =
            paciente.nome;

        document.getElementById('dados-paciente').textContent =
            idade + ' | ' +
            (paciente.sexo || 'Sexo nao informado') + ' | ' +
            status;

        document.getElementById('prontuario-paciente').textContent =
            'Paciente: ' + paciente.id;

        document.getElementById('convenio-paciente').textContent =
            'Convênio: ' + (paciente.convenio || 'Nao informado');

    } catch (erro) {

        console.error(erro);
    }
}

// Carregar diagnostico
async function carregarDiagnostico() {

    try {

        const resposta = await fetch('/diagnostico/' + atendimentoId);

        if (!resposta.ok) {

            alert('Erro ao carregar diagnostico');
            return false;
        }

        const diagnostico = await resposta.json();

        // Verificar se ja existe um diagnostico cadastrado
        diagnosticoExiste = diagnostico !== null;

        // Preencher os campos
        if (diagnostico) {

            for (const campo of campos) {

                document.getElementById(campo).value =
                    diagnostico[campo] || '';
            }
        }

        return true;

    } catch (erro) {

        console.error(erro);
        alert('Erro ao carregar diagnostico');

        return false;
    }
}

// Carregar medico conectado
async function carregarMedico() {

    try {

        const resposta = await fetch('/sessao');

        if (!resposta.ok) {

            document.getElementById('nome-medico').textContent =
                'Sessao indisponivel';

            return;
        }

        const medico = await resposta.json();

        medicoConectado = medico;

        document.getElementById('nome-medico').textContent =
            medico.nome;

        document.getElementById('dados-medico').textContent =
            medico.perfil;

    } catch (erro) {

        console.error(erro);

        document.getElementById('nome-medico').textContent =
            'Erro ao carregar medico';
    }
}

// Salvar diagnostico
async function salvarDiagnostico() {

    if (!podeEditar || botaoSalvar.disabled) {

        return;
    }

    const dados = {};

    let preenchido = false;

    // Buscar os valores dos campos
    for (const campo of campos) {

        dados[campo] =
            document.getElementById(campo).value.trim();

        if (dados[campo] !== '') {

            preenchido = true;
        }
    }

    // Impedir salvamento vazio
    if (!preenchido) {

        alert('Preencha pelo menos um campo');

        document.getElementById('hipotese_diagnostica').focus();

        return;
    }

    let metodo = 'POST';

    if (diagnosticoExiste) {

        metodo = 'PUT';
    }

    bloquearCampos(true);

    try {

        const resposta = await fetch('/diagnostico/' + atendimentoId, {

            method: metodo,

            headers: {
                'Content-Type': 'application/json'
            },

            body: JSON.stringify(dados)
        });

        const resultado = await resposta.json();

        if (!resposta.ok) {

            alert(resultado.mensagem || 'Erro ao salvar diagnostico');

            if (
                resposta.status === 401 ||
                resposta.status === 403 ||
                resposta.status === 404 ||
                resposta.status === 409 ||
                resultado.mensagem === 'Atendimento ja finalizado'
            ) {

                podeEditar = false;
            }

            return;
        }

        diagnosticoExiste = true;

        alert(resultado.mensagem);

    } catch (erro) {

        console.error(erro);

        alert('Nao foi possivel confirmar o salvamento.');

        podeEditar = false;

    } finally {

        bloquearCampos(!podeEditar);
    }
}

// Limpar campos do diagnostico
function limparDiagnostico() {

    if (!podeEditar || botaoLimpar.disabled) {

        return;
    }

    const confirmar = confirm(
        'Deseja limpar todos os campos do diagnostico?'
    );

    if (!confirmar) {

        return;
    }

    for (const campo of campos) {

        document.getElementById(campo).value = '';
    }

    document.getElementById('hipotese_diagnostica').focus();
}

// Manter o atendimento ao trocar de aba
function configurarAbas() {

    if (!Number.isInteger(atendimentoId) || atendimentoId <= 0) {

        return;
    }

    const abas = document.querySelectorAll('.abas a');

    for (const aba of abas) {

        aba.href = aba.href + '?id=' + atendimentoId;
    }
}

// Configurar o botao salvar
botaoSalvar.addEventListener('click', salvarDiagnostico);

// Configurar o botao limpar
botaoLimpar.addEventListener('click', limparDiagnostico);

// Iniciar a pagina
async function iniciarPagina() {

    bloquearCampos(true);

    configurarAbas();

    await carregarMedico();

    await carregarAtendimento();
}

iniciarPagina();
