async function carregarDashboard() {

    try {

        const respostaPacientes = await fetch('/pacientes');
        const respostaConsultas = await fetch('/consultas');
        const respostaUsuario = await fetch('/sessao');

        if (respostaPacientes.status === 401 ||
            respostaConsultas.status === 401 ||
            respostaUsuario.status === 401) {

            window.location.href = '/login.html';
            return;

        }

        if (!respostaPacientes.ok ||
            !respostaConsultas.ok ||
            !respostaUsuario.ok) {

            alert('Erro ao carregar o dashboard.');
            return;

        }

        const pacientes = await respostaPacientes.json();
        const consultas = await respostaConsultas.json();
        const usuario = await respostaUsuario.json();

        const hoje = new Date().toLocaleDateString('en-CA');

        const consultasHoje = consultas.filter(consulta =>
            consulta.data_consulta.slice(0, 10) === hoje
        );

        const realizadas = consultasHoje.filter(consulta =>
            consulta.status === 'Realizada'
        );

        const pendentes = consultasHoje.filter(consulta =>
            consulta.status === 'Agendada' ||
            consulta.status === 'Confirmada'
        );

        document.getElementById('total-pacientes').textContent = pacientes.length;

        document.getElementById('consultas-hoje').textContent = consultasHoje.length;

        document.getElementById('consultas-realizadas').textContent =
            realizadas.length + ' realizadas';

        document.getElementById('consultas-pendentes').textContent = pendentes.length;

        atualizarSaudacao(usuario);
        atualizarGrafico(consultas);
        atualizarAgendamentos(consultas);
        atualizarAtendimentos(consultas);

    } catch (erro) {

        alert('Erro ao conectar com o servidor.');

    }

}


// Saudação do usuário

function atualizarSaudacao(usuario) {

    const hora = new Date().getHours();

    let saudacao = '';

    if (hora < 12) {

        saudacao = 'Bom dia';

    } else if (hora < 18) {

        saudacao = 'Boa tarde';

    } else {

        saudacao = 'Boa noite';

    }

    document.getElementById('saudacao').textContent =
        saudacao + ', ' + usuario.nome;

}


// Gráfico semanal

function atualizarGrafico(consultas) {

    const dias = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
    const quantidades = [];

    const segunda = new Date();

    const diaSemana = (segunda.getDay() + 6) % 7;

    segunda.setDate(segunda.getDate() - diaSemana);

    for (let i = 0; i < 7; i++) {

        const data = new Date(segunda);

        data.setDate(segunda.getDate() + i);

        const dataFormatada = data.toLocaleDateString('en-CA');

        const quantidade = consultas.filter(consulta =>
            consulta.data_consulta.slice(0, 10) === dataFormatada &&
            consulta.status !== 'Cancelada'
        ).length;

        quantidades.push(quantidade);

    }

    const maior = Math.max(...quantidades, 1);

    for (let i = 0; i < 7; i++) {

        const barra = document.getElementById(dias[i]);

        barra.style.height = (quantidades[i] / maior * 160) + 'px';

        barra.title = quantidades[i] + ' consultas';

    }

}


// Próximos agendamentos

function atualizarAgendamentos(consultas) {

    const lista = document.getElementById('lista-agendamentos');

    lista.innerHTML = '';

    const agora = new Date();

    const proximas = consultas.filter(consulta => {

        const data = consulta.data_consulta.slice(0, 10);

        const horario = consulta.horario;

        const dataConsulta = new Date(data + 'T' + horario);

        return dataConsulta >= agora &&
            (consulta.status === 'Agendada' ||
             consulta.status === 'Confirmada');

    });

    if (proximas.length === 0) {

        lista.textContent = 'Nenhum próximo agendamento.';

        return;

    }

    proximas.slice(0, 5).forEach(consulta => {

        const agendamento = document.createElement('div');

        agendamento.className = 'agendamento';

        const nome = document.createElement('h3');

        nome.textContent = consulta.paciente;

        const descricao = document.createElement('p');

        const data = consulta.data_consulta.slice(0, 10)
            .split('-').reverse().join('/');

        const horario = consulta.horario.slice(0, 5);

        descricao.textContent = data + ' - ' + horario +
            ' - ' + (consulta.tipo || 'Consulta');

        agendamento.appendChild(nome);
        agendamento.appendChild(descricao);

        lista.appendChild(agendamento);

    });

}


// Atendimentos recentes

function atualizarAtendimentos(consultas) {

    const tabela = document.getElementById('lista-atendimentos');

    tabela.innerHTML = '';

    const atendimentos = consultas.filter(consulta =>
        consulta.status === 'Realizada'
    );

    atendimentos.reverse();

    if (atendimentos.length === 0) {

        tabela.innerHTML = `
            <tr>
                <td colspan="4">Nenhum atendimento realizado.</td>
            </tr>
        `;

        return;

    }

    atendimentos.slice(0, 5).forEach(consulta => {

        const linha = document.createElement('tr');

        const paciente = document.createElement('td');
        paciente.textContent = consulta.paciente;

        const data = document.createElement('td');
        data.textContent = consulta.data_consulta.slice(0, 10)
            .split('-').reverse().join('/');

        const tipo = document.createElement('td');
        tipo.textContent = consulta.tipo || 'Consulta';

        const status = document.createElement('td');
        status.textContent = consulta.status;
        status.className = 'concluido';

        linha.appendChild(paciente);
        linha.appendChild(data);
        linha.appendChild(tipo);
        linha.appendChild(status);

        tabela.appendChild(linha);

    });

}

carregarDashboard();