// Identificar atendimento
const parametros = new URLSearchParams(window.location.search);
const atendimentoId = Number(parametros.get('id'));

// Identificar botoes
const botaoAdicionar = document.getElementById('botao-adicionar');
const botaoSalvar = document.getElementById('botao-salvar');
const botaoLimpar = document.getElementById('botao-limpar');

// Campos dos medicamentos
const camposMedicamento = [
    'nome_medicamento',
    'apresentacao',
    'concentracao',
    'dose',
    'via_administracao',
    'frequencia',
    'duracao',
    'quantidade'
];

// Campos das orientacoes
const camposOrientacao = [
    'orientacoes_paciente',
    'cuidados_recomendacoes',
    'retorno_medico'
];

// Controle da prescricao
let medicoConectado = null;
let prescricaoExiste = false;
let podeEditar = false;
let medicamentoEditando = null;
let medicamentos = [];
let salvando = false;

// Manter atendimento nas abas
function configurarAbas() {

    const abas = document.querySelectorAll('.abas a');

    if (Number.isInteger(atendimentoId) && atendimentoId > 0) {

        for (const aba of abas) {

            aba.href = aba.getAttribute('href') + '?id=' + atendimentoId;
        }
    }
}

// Bloquear ou liberar campos
function bloquearCampos(bloqueado) {

    for (const campo of camposMedicamento) {

        document.getElementById(campo).readOnly = bloqueado;
    }

    for (const campo of camposOrientacao) {

        document.getElementById(campo).readOnly = bloqueado;
    }

    botaoAdicionar.disabled = bloqueado;
    botaoSalvar.disabled = bloqueado;
    botaoLimpar.disabled = bloqueado;

    const botoes = document.querySelectorAll('#lista-medicamentos button');

    for (const botao of botoes) {

        botao.disabled = bloqueado;
    }
}

// Carregar medico conectado
async function carregarMedico() {

    const resposta = await fetch('/sessao');

    if (!resposta.ok) {

        window.location.href = 'login.html';

        return false;
    }

    medicoConectado = await resposta.json();

    document.getElementById('nome-medico').textContent =
        medicoConectado.nome;

    document.getElementById('dados-medico').textContent =
        medicoConectado.perfil;

    return true;
}

// Calcular idade do paciente
function calcularIdade(nascimento) {

    if (!nascimento) {

        return 'Idade nao informada';
    }

    const hoje = new Date();
    const data = new Date(nascimento);

    if (isNaN(data.getTime())) {

        return 'Idade nao informada';
    }

    let idade = hoje.getFullYear() - data.getFullYear();

    const mes = hoje.getMonth() - data.getMonth();

    if (mes < 0 ||
        (mes === 0 && hoje.getDate() < data.getDate())) {

        idade--;
    }

    if (idade < 0) {

        return 'Idade nao informada';
    }

    if (idade === 0) {

        return 'Menor de 1 ano';
    }

    return idade + ' anos';
}

// Carregar paciente
async function carregarPaciente(pacienteId, status) {

    const resposta = await fetch('/pacientes/' + pacienteId);

    if (!resposta.ok) {

        throw new Error('Nao foi possivel carregar o paciente');
    }

    const paciente = await resposta.json();

    document.getElementById('nome-paciente').textContent =
        paciente.nome;

    document.getElementById('dados-paciente').textContent =
        calcularIdade(paciente.data_nascimento) + ' | ' +
        (paciente.sexo || 'Nao informado') + ' | ' + status;

    document.getElementById('prontuario-paciente').textContent =
        'Paciente: ' + paciente.id;

    document.getElementById('convenio-paciente').textContent =
        'Convênio: ' + (paciente.convenio || 'Nao informado');
}

// Carregar atendimento
async function carregarAtendimento() {

    if (!Number.isInteger(atendimentoId) || atendimentoId <= 0) {

        throw new Error('Atendimento nao informado');
    }

    const resposta = await fetch('/atendimentos/' + atendimentoId);

    if (!resposta.ok) {

        throw new Error('Atendimento indisponivel');
    }

    const atendimento = await resposta.json();

    await carregarPaciente(
        atendimento.paciente_id,
        atendimento.status
    );

    // Verificar permissao de edicao
    podeEditar =
        medicoConectado.perfil === 'Médico' &&
        medicoConectado.id === atendimento.usuario_id &&
        atendimento.status === 'Em andamento';
}

// Realizar requisicoes da prescricao
async function requisitar(rota, metodo, dados) {

    const opcoes = {
        method: metodo
    };

    if (dados !== undefined) {

        opcoes.headers = {
            'Content-Type': 'application/json'
        };

        opcoes.body = JSON.stringify(dados);
    }

    const resposta = await fetch(rota, opcoes);

    if (resposta.status === 401) {

        podeEditar = false;

        bloquearCampos(true);

        window.location.href = 'login.html';

        throw new Error('Sessao encerrada');
    }

    const resultado = await resposta.json();

    if (!resposta.ok) {

        if (resposta.status === 403 ||
            resposta.status === 404 ||
            resposta.status === 409 ||
            resultado.mensagem === 'Atendimento ja finalizado') {

            podeEditar = false;

            bloquearCampos(true);
        }

        throw new Error(
            resultado.mensagem || 'Erro na requisicao'
        );
    }

    return resultado;
}

// Carregar prescricao
async function carregarPrescricao() {

    const prescricao = await requisitar(
        '/prescricao/' + atendimentoId,
        'GET'
    );

    prescricaoExiste = prescricao !== null;

    medicamentos = prescricao
        ? prescricao.medicamentos : [];

    for (const campo of camposOrientacao) {

        document.getElementById(campo).value =
            prescricao ? prescricao[campo] || '' : '';
    }

    exibirMedicamentos();
}

// Atualizar somente a lista de medicamentos
async function atualizarMedicamentos() {

    const prescricao = await requisitar(
        '/prescricao/' + atendimentoId,
        'GET'
    );

    if (!prescricao) {

        throw new Error('Prescricao nao encontrada');
    }

    medicamentos = prescricao.medicamentos;

    exibirMedicamentos();
}

// Exibir medicamentos cadastrados
function exibirMedicamentos() {

    const lista = document.getElementById('lista-medicamentos');
    const resumo = document.getElementById('resumo-prescricao');

    lista.textContent = '';

    if (medicamentos.length === 0) {

        lista.textContent = 'Nenhum medicamento cadastrado.';

        resumo.textContent = 'Nenhum medicamento cadastrado.';

        return;
    }

    const nomes = [];

    for (const medicamento of medicamentos) {

        const cartao = document.createElement('div');
        cartao.className = 'sistema-exame';

        const titulo = document.createElement('h3');
        titulo.textContent = medicamento.nome_medicamento;

        cartao.appendChild(titulo);

        nomes.push(medicamento.nome_medicamento);

        // Exibir informacoes do medicamento
        const rotulos = [
            'Apresentação',
            'Concentração',
            'Dose',
            'Via de administração',
            'Frequência',
            'Duração',
            'Quantidade'
        ];

        for (let i = 1; i < camposMedicamento.length; i++) {

            const campo = camposMedicamento[i];

            if (medicamento[campo]) {

                const texto = document.createElement('p');

                texto.textContent =
                    rotulos[i - 1] + ': ' + medicamento[campo];

                cartao.appendChild(texto);
            }
        }

        // Criar botoes de edicao e exclusao
        const acoes = document.createElement('div');
        acoes.className = 'acoes-exame';

        const editar = document.createElement('button');
        editar.className = 'botao-limpar';
        editar.textContent = 'Editar';
        editar.disabled = !podeEditar || salvando;

        editar.addEventListener('click', function () {

            editarMedicamento(medicamento);
        });

        const excluir = document.createElement('button');
        excluir.className = 'botao-limpar';
        excluir.textContent = 'Excluir';
        excluir.disabled = !podeEditar || salvando;

        excluir.addEventListener('click', function () {

            excluirMedicamento(medicamento.id);
        });

        acoes.appendChild(editar);
        acoes.appendChild(excluir);

        cartao.appendChild(acoes);

        lista.appendChild(cartao);
    }

    resumo.textContent = nomes.join(' | ');
}

// Obter valores dos campos
function obterDados(campos) {

    const dados = {};

    for (const campo of campos) {

        dados[campo] =
            document.getElementById(campo).value.trim();
    }

    return dados;
}

// Criar prescricao quando necessario
async function criarPrescricao() {

    if (prescricaoExiste) {

        return;
    }

    await requisitar(
        '/prescricao/' + atendimentoId,
        'POST',
        {}
    );

    prescricaoExiste = true;
}

// Limpar campos do medicamento
function limparMedicamento() {

    for (const campo of camposMedicamento) {

        document.getElementById(campo).value = '';
    }

    medicamentoEditando = null;

    botaoAdicionar.textContent = 'Adicionar Medicamento';
}

// Preparar edicao do medicamento
function editarMedicamento(medicamento) {

    if (!podeEditar || salvando) {

        return;
    }

    medicamentoEditando = medicamento.id;

    for (const campo of camposMedicamento) {

        document.getElementById(campo).value =
            medicamento[campo] || '';
    }

    botaoAdicionar.textContent = 'Atualizar Medicamento';

    document.getElementById('nome_medicamento').focus();
}

// Adicionar ou atualizar medicamento
async function salvarMedicamento() {

    if (!podeEditar || salvando) {

        return;
    }

    const dados = obterDados(camposMedicamento);

    if (!dados.nome_medicamento) {

        alert('Informe o nome do medicamento');

        return;
    }

    salvando = true;

    bloquearCampos(true);

    try {

        await criarPrescricao();

        let rota =
            '/prescricao/' + atendimentoId + '/medicamentos';

        let metodo = 'POST';

        if (medicamentoEditando !== null) {

            rota += '/' + medicamentoEditando;

            metodo = 'PUT';
        }

        const resultado = await requisitar(
            rota,
            metodo,
            dados
        );

        limparMedicamento();

        await atualizarMedicamentos();

        alert(resultado.mensagem);

    } catch (erro) {

        podeEditar = false;

        alert(erro.message + '. Atualize a pagina para conferir os dados.');

    } finally {

        salvando = false;

        bloquearCampos(!podeEditar);
    }
}

// Excluir medicamento
async function excluirMedicamento(id) {

    if (!podeEditar || salvando) {

        return;
    }

    if (!confirm('Deseja excluir este medicamento?')) {

        return;
    }

    salvando = true;

    bloquearCampos(true);

    try {

        const resultado = await requisitar(
            '/prescricao/' + atendimentoId + '/medicamentos/' + id,
            'DELETE'
        );

        if (medicamentoEditando === id) {

            limparMedicamento();
        }

        await atualizarMedicamentos();

        alert(resultado.mensagem);

    } catch (erro) {

        podeEditar = false;

        alert(erro.message + '. Atualize a pagina para conferir os dados.');

    } finally {

        salvando = false;

        bloquearCampos(!podeEditar);
    }
}

// Salvar orientacoes da prescricao
async function salvarPrescricao() {

    if (!podeEditar || salvando) {

        return;
    }

    const medicamento = obterDados(camposMedicamento);

    if (Object.values(medicamento).some(valor => valor !== '')) {

        alert('Adicione ou atualize o medicamento antes de salvar as orientacoes.');

        return;
    }

    const dados = obterDados(camposOrientacao);

    salvando = true;

    bloquearCampos(true);

    try {

        const metodo = prescricaoExiste ? 'PUT' : 'POST';

        const resultado = await requisitar(
            '/prescricao/' + atendimentoId,
            metodo,
            dados
        );

        prescricaoExiste = true;

        alert(resultado.mensagem);

    } catch (erro) {

        podeEditar = false;

        alert(erro.message + '. Atualize a pagina para conferir os dados.');

    } finally {

        salvando = false;

        bloquearCampos(!podeEditar);
    }
}

// Limpar campos sem excluir dados do banco
function limparPrescricao() {

    if (!podeEditar || salvando) {

        return;
    }

    if (!confirm('Deseja limpar os campos? Os medicamentos cadastrados serao mantidos.')) {

        return;
    }

    limparMedicamento();

    for (const campo of camposOrientacao) {

        document.getElementById(campo).value = '';
    }
}

// Eventos dos botoes
botaoAdicionar.addEventListener('click', salvarMedicamento);
botaoSalvar.addEventListener('click', salvarPrescricao);
botaoLimpar.addEventListener('click', limparPrescricao);

// Iniciar pagina
async function iniciarPagina() {

    bloquearCampos(true);

    configurarAbas();

    try {

        const conectado = await carregarMedico();

        if (!conectado) {

            return;
        }

        await carregarAtendimento();

        await carregarPrescricao();

        bloquearCampos(!podeEditar);

    } catch (erro) {

        podeEditar = false;

        bloquearCampos(true);

        alert(erro.message);
    }
}

iniciarPagina();
