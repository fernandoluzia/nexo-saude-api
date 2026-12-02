// Identificar o atendimento pela URL
const parametros = new URLSearchParams(window.location.search);
const atendimentoId = Number(parametros.get('id'));

// Identificar os botoes
const botaoSalvar = document.getElementById('botao-salvar');
const botaoLimpar = document.getElementById('botao-limpar');

// Armazenar o medico conectado
let medicoConectado = null;

// Controlar o evolucao e a permissao de edicao
let evolucaoExiste = false;
let podeEditar = false;

// Identificar os campos do evolucao
const campos = [
    'data_atendimento',
    'horario',
    'tipo_atendimento',
    'estado_clinico',
    'evolucao_sintomas',
    'resposta_tratamento',
    'intercorrencias',
    'resultados_exames',
    'interpretacao_clinica',
    'conduta_adotada',
    'alteracoes_tratamento',
    'orientacoes_paciente',
    'plano_terapeutico',
    'previsao_retorno',
    'observacoes_adicionais'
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

        // Buscar os dados do evolucao
        const evolucaoCarregado = await carregarEvolucao();

        await carregarHistorico();

        // Verificar permissao de edicao
        if (evolucaoCarregado) {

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

// Carregar evolucao
async function carregarEvolucao() {

    try {

        const resposta = await fetch('/evolucao/' + atendimentoId);

        if (!resposta.ok) {

            alert('Erro ao carregar evolucao');
            return false;
        }

        const evolucao = await resposta.json();

        // Verificar se ja existe um evolucao cadastrado
        evolucaoExiste = evolucao !== null;

        // Preencher os campos
        if (evolucao) {

            for (const campo of campos) {

                document.getElementById(campo).value =
                    evolucao[campo] || '';
            }
        }

        return true;

    } catch (erro) {

        console.error(erro);
        alert('Erro ao carregar evolucao');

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

// Salvar evolucao
async function salvarEvolucao() {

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

        document.getElementById('estado_clinico').focus();

        return;
    }

    let metodo = 'POST';

    if (evolucaoExiste) {

        metodo = 'PUT';
    }

    bloquearCampos(true);

    try {

        const resposta = await fetch('/evolucao/' + atendimentoId, {

            method: metodo,

            headers: {
                'Content-Type': 'application/json'
            },

            body: JSON.stringify(dados)
        });

        const resultado = await resposta.json();

        if (!resposta.ok) {

            alert(resultado.mensagem || 'Erro ao salvar evolucao');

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

        evolucaoExiste = true;

        alert(resultado.mensagem);

    } catch (erro) {

        console.error(erro);

        alert('Nao foi possivel confirmar o salvamento.');

        podeEditar = false;

    } finally {

        bloquearCampos(!podeEditar);
    }
}

// Limpar campos do evolucao
function limparEvolucao() {

    if (!podeEditar || botaoLimpar.disabled) {

        return;
    }

    const confirmar = confirm(
        'Deseja limpar todos os campos do evolucao?'
    );

    if (!confirmar) {

        return;
    }

    for (const campo of campos) {

        document.getElementById(campo).value = '';
    }

    document.getElementById('estado_clinico').focus();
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
botaoSalvar.addEventListener('click', salvarEvolucao);

// Configurar o botao limpar
botaoLimpar.addEventListener('click', limparEvolucao);


// Carregar o historico de evolucoes do paciente
async function carregarHistorico() {

    const lista = document.getElementById('lista-evolucoes');

    try {

        const resposta = await fetch(
            '/evolucao/' + atendimentoId + '/historico'
        );

        if (!resposta.ok) {

            lista.textContent = 'Erro ao carregar historico';
            return;
        }

        const historico = await resposta.json();

        lista.textContent = '';

        if (historico.length === 0) {

            lista.textContent = 'Nenhuma outra evolucao registrada.';
            return;
        }

        for (const evolucao of historico) {

            const cartao = document.createElement('div');
            cartao.className = 'sistema-exame';

            const titulo = document.createElement('h3');

            let data = 'Data nao informada';

            if (evolucao.data_atendimento) {

                data = evolucao.data_atendimento
                    .split('-').reverse().join('/');
            }

            titulo.textContent =
                data + ' - ' + (evolucao.horario || '');

            const medico = document.createElement('p');
            medico.textContent = evolucao.medico || 'Medico nao informado';

            const descricao = document.createElement('p');
            descricao.textContent =
                evolucao.estado_clinico || 'Sem descricao';

            const acoes = document.createElement('div');
            acoes.className = 'acoes-exame';

            const botao = document.createElement('button');
            botao.className = 'botao-limpar';
            botao.textContent = 'Visualizar';

            // Mostrar os dados sem alterar o atendimento atual
            const detalhes = document.createElement('div');
            detalhes.hidden = true;

            for (const campo of campos) {

                const informacao = document.createElement('p');

                informacao.textContent =
                    campo.replace(/_/g, ' ') + ': ' +
                    (evolucao[campo] || 'Nao informado');

                detalhes.appendChild(informacao);
            }

            botao.addEventListener('click', function () {

                detalhes.hidden = !detalhes.hidden;

                if (detalhes.hidden) {

                    botao.textContent = 'Visualizar';

                } else {

                    botao.textContent = 'Ocultar';
                }
            });

            acoes.appendChild(botao);

            cartao.appendChild(titulo);
            cartao.appendChild(medico);
            cartao.appendChild(descricao);
            cartao.appendChild(acoes);
            cartao.appendChild(detalhes);

            lista.appendChild(cartao);
        }

    } catch (erro) {

        console.error(erro);

        lista.textContent = 'Erro ao carregar historico';
    }
}

// Iniciar a pagina
async function iniciarPagina() {

    bloquearCampos(true);

    configurarAbas();

    await carregarMedico();

    await carregarAtendimento();
}

iniciarPagina();
