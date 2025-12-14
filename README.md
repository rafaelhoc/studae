# Studaê 🎓📚

Studaê é um sistema web voltado para organização, foco e produtividade nos estudos, desenvolvido como **trabalho interdisciplinar do 1º período de Engenharia de Software da PUC Minas**.

O projeto tem como objetivo ajudar estudantes a organizarem suas tarefas, acompanharem seu progresso e manterem disciplina nos estudos de forma prática e motivadora.

## 🚀 Funcionalidades

- Autenticação e perfil de usuário
- Dashboard com indicadores de desempenho
- To-do list de tarefas
- Calendário de estudos
- Timer Pomodoro
- Metas diárias e semanais
- Sistema de conquistas e gamificação

## 🛠️ Tecnologias Utilizadas

- **HTML, CSS e JavaScript**
- **Bootstrap 5**
- **Chart.js**, **D3.js** e **FullCalendar**
- **Node.js e JSON Server**
- **Git e GitHub**

## 📸 Demonstração

### Telas do sistema

#### Login
![Login](media/images/login.png)

#### Cadastro
![Cadastro](media/images/register.png)

#### Dashboard
![Dashboard](media/images/dashboard.png)

#### Calendário
![Calendário](media/images/calendar.png)

#### Pomodoro
![Pomodoro](media/images/pomodoro.png)

#### Tarefas
![Tarefas](media/images/tasks.png)

#### Metas
![Metas](media/images/goals.png)

#### Conquistas
![Conquistas](media/images/achievements.png)

### 🎥 Vídeo Pitch
[Assista ao vídeo](https://youtu.be/XECSt7EpWrM)

## ▶️ Como executar o projeto

### Pré-requisitos
- Node.js
- npm
- Visual Studio Code  
- Live Server (extensão do VS Code – recomendado)

### Instruções

1. Clone o repositório:
```bash
git clone https://github.com/rafaelhoc/studae.git
```

2. Acesse a pasta do projeto
```bash
cd studae
```

3. Instale as dependências
```bash
npm install
```

4. Inicie o sistema (JSON Server)
```bash
npm start
```

### Acessando e encerrando o sistema

O sistema ficará disponível em: http://localhost:3000

Para parar o servidor, pressione: **Ctrl + C**

## 📝 Observações

- O sistema não utiliza banco de dados real, apenas arquivos JSON para armazenamento de dados.

- Caso queira personalizar a porta ou o comportamento do servidor JSON, edite o script de start no package.json.

- Para testes e desenvolvimento rápido, é recomendado usar a extensão Live Server no VS Code.

- Este projeto é voltado principalmente para estudos e demonstração acadêmica, não sendo recomendado para produção sem ajustes de segurança.