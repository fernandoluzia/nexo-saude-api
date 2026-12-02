// Identificar o atendimento pela URL
const parametros = new URLSearchParams(window.location.search);
const atendimentoId = Number(parametros.get('id'));

// Identificar os botoes
const botaoSalvar = document.getElementById('botao-salvar');
const botaoLimpar = document.getElementById('botao-limpar');

// Armazenar o medico conectado
let medicoConectado = null;

// Controlar a anamnese e a permissao de edicao
let anamneseExiste = false;
let podeEditar = false;

// Identificar os campos da anamnese
const campos = [
    'queixa_principal',
    'duracao',
    'historia_doenca_atual',
    'antecedentes_pessoais',
    'antecedentes_familiares',
    'habitos_vida',
    'revisao_sistemas',
    'observacoes'
];

// Configurar as abas do prontuario
function configurarAbas() {

    if (!Number.isInteger(atendimentoId) || atendimentoId <= 0) {

        return;
    }

    const abas = document.querySelectorAll('.abas a');

    for (const aba of abas) {

        const endereco = aba.getAttribute('href');

        aba.href = endereco + '?id=' + atendimentoId;
    }
}

// Bloquear ou liberar os campos da anamnese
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

        // Buscar os dados da anamnese
        const anamneseCarregada = await carregarAnamnese();

        // Verificar permissao somente apos carregar a anamnese
        if (anamneseCarregada) {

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

// Carregar anamnese
async function carregarAnamnese() {

    try {

        const resposta = await fetch('/anamnese/' + atendimentoId);

        if (!resposta.ok) {

            alert('Erro ao carregar anamnese');
            return false;
        }

        const anamnese = await resposta.json();

        // Verificar se ja existe uma anamnese cadastrada
        anamneseExiste = anamnese !== null;

        // Preencher os campos
        if (anamnese) {

            for (const campo of campos) {

                document.getElementById(campo).value =
                    anamnese[campo] || '';
            }
        }

        return true;

    } catch (erro) {

        console.error(erro);
        alert('Erro ao carregar anamnese');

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

        // Guardar os dados do medico conectado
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

// Salvar anamnese
async function salvarAnamnese() {

    if (!podeEditar || botaoSalvar.disabled) {

        return;
    }

    const dados = {};

    for (const campo of campos) {

        dados[campo] =
            document.getElementById(campo).value.trim();
    }

    if (dados.queixa_principal === '') {

        alert('Preencha a queixa principal');

        document.getElementById('queixa_principal').focus();

        return;
    }

    let metodo = 'POST';

    if (anamneseExiste) {

        metodo = 'PUT';
    }

    bloquearCampos(true);

    try {

        const resposta = await fetch('/anamnese/' + atendimentoId, {

            method: metodo,

            headers: {
                'Content-Type': 'application/json'
            },

            body: JSON.stringify(dados)
        });

        const resultado = await resposta.json();

        if (!resposta.ok) {

            alert(resultado.mensagem || 'Erro ao salvar anamnese');

            if (
                resposta.status === 401 ||
                resposta.status === 403 ||
                resposta.status === 404 ||
                resposta.status === 409
            ) {

                podeEditar = false;
            }

            return;
        }

        anamneseExiste = true;

        alert(resultado.mensagem);

    } catch (erro) {

        console.error(erro);

        alert('Nao foi possivel confirmar o salvamento.');

        podeEditar = false;

    } finally {

        bloquearCampos(!podeEditar);
    }
}

// Limpar campos da anamnese
function limparAnamnese() {

    if (!podeEditar || botaoLimpar.disabled) {

        return;
    }

    const confirmar = confirm(
        'Deseja limpar todos os campos da anamnese?'
    );

    if (!confirmar) {

        return;
    }

    for (const campo of campos) {

        document.getElementById(campo).value = '';
    }

    document.getElementById('queixa_principal').focus();
}

// Configurar o botao salvar
botaoSalvar.addEventListener('click', salvarAnamnese);

// Configurar o botao limpar
botaoLimpar.addEventListener('click', limparAnamnese);

// Iniciar a pagina
async function iniciarPagina() {

    bloquearCampos(true);

    configurarAbas();

    await carregarMedico();

    await carregarAtendimento();
}

iniciarPagina();